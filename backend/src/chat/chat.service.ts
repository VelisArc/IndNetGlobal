import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ChatUpload } from './entities/chat-upload.entity';
import { ChatMessageDraft } from './entities/chat-draft.entity';
import { resolveChatAttachments } from './chat-attachment';
import { createHash } from 'node:crypto';
import {
  Conversation,
  Message,
  ConversationParticipant,
  ChatNotification,
  ChatReport,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { User } from '../iam/entities/user.entity';
import { OrganizationConnection } from '../iam/entities/organization-connection.entity';
import { Inquiry } from '../subscription/entities/subscription.entity';
import { requireEnum, requireString, requireUuid } from '../utils/validation.util';
import { decodeUploadFilename } from '../utils/upload-validation.util';

export interface SendMessageDto {
  conversationId: string;
  senderId: string;
  content: string;
  messageType?: string;
  attachments?: any[];
  clientRequestId?: string;
  /** Internal snapshot guard used when sending a saved draft. */
  draft?: { id: string; revision: number };
}

export interface CreateConversationDto {
  type: string;
  name?: string;
  organizationId?: string;
  createdBy: string;
  participantIds: string[];
  description?: string;
  metadata?: Record<string, any>;
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly realtime: RealtimeGateway,
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,
    @InjectRepository(ConversationParticipant)
    private readonly participantRepo: Repository<ConversationParticipant>,
    @InjectRepository(ChatNotification)
    private readonly notificationRepo: Repository<ChatNotification>,
    @InjectRepository(ChatReport)
    private readonly reportRepo: Repository<ChatReport>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(OrganizationConnection)
    private readonly connectionRepo: Repository<OrganizationConnection>,
    @InjectRepository(Inquiry)
    private readonly inquiryRepo: Repository<Inquiry>,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Access control helpers
  // ============================================================

  async isParticipant(
    conversationId: string,
    userId: string,
  ): Promise<boolean> {
    const participant = await this.participantRepo.findOne({
      where: {
        conversation_id: conversationId,
        user_id: userId,
        is_active: true,
      },
    });
    return !!participant;
  }

  async assertParticipant(
    conversationId: string,
    userId: string,
  ): Promise<ConversationParticipant> {
    const participant = await this.participantRepo.findOne({
      where: {
        conversation_id: conversationId,
        user_id: userId,
        is_active: true,
      },
    });
    if (!participant) {
      // 404 avoids leaking conversation existence across tenants.
      throw new NotFoundException('Conversation not found');
    }
    return participant;
  }

  async getMessageForUser(messageId: string, userId: string): Promise<Message> {
    const message = await this.messageRepo.findOne({
      where: { id: messageId },
    });
    if (!message) throw new NotFoundException('Message not found');
    await this.assertParticipant(message.conversation_id, userId);
    return message;
  }

  private async assertMessageOwner(
    messageId: string,
    userId: string,
  ): Promise<Message> {
    const message = await this.getMessageForUser(messageId, userId);
    if (message.sender_id !== userId) {
      throw new ForbiddenException('You can only modify your own messages');
    }
    return message;
  }

  private async assertUsersExist(userIds: string[]): Promise<void> {
    const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
    if (uniqueIds.length === 0) return;
    const users = await this.userRepo.find({
      where: { id: In(uniqueIds) },
      select: ['id'],
    });
    if (users.length !== uniqueIds.length) {
      throw new NotFoundException('One or more participants do not exist');
    }
  }

  /**
   * Cross-tenant chat is allowed only with an accepted organisation
   * connection. Without this check any authenticated user could start a
   * conversation (or a DM) with every other tenant just by guessing a UUID.
   */
  private async assertParticipantsAllowed(
    actorUserId: string,
    participantIds: string[],
  ): Promise<void> {
    const uniqueIds = Array.from(new Set(participantIds.filter(Boolean)));
    if (uniqueIds.length === 0) return;

    const actor = await this.userRepo.findOne({
      where: { id: actorUserId },
      select: ['id', 'organization_id'],
    });
    if (!actor) throw new NotFoundException('Acting user not found');

    const users = await this.userRepo.find({
      where: { id: In(uniqueIds) },
      select: ['id', 'organization_id'],
    });
    if (users.length !== uniqueIds.length) {
      throw new NotFoundException('One or more participants do not exist');
    }

    const foreignOrgIds = Array.from(
      new Set(
        users
          .filter((user) => user.organization_id !== actor.organization_id)
          .map((user) => user.organization_id)
          .filter(Boolean),
      ),
    );
    if (foreignOrgIds.length === 0) return;
    if (!actor.organization_id) {
      throw new ForbiddenException(
        'Cross-organisation conversations require an organisation account',
      );
    }

    const connections = await this.connectionRepo.find({
      where: [
        { sender_org_id: actor.organization_id, status: 'accepted' },
        { receiver_org_id: actor.organization_id, status: 'accepted' },
      ],
    });
    const allowedOrgIds = new Set(
      connections.map((connection) =>
        connection.sender_org_id === actor.organization_id
          ? connection.receiver_org_id
          : connection.sender_org_id,
      ),
    );

    // Buyers and suppliers who already exchanged an inquiry (RFQ) are
    // legitimate counterparties and must be able to discuss it in chat even
    // before they formally "connect" in the ecosystem registry.
    if (foreignOrgIds.length > 0) {
      const inquiries = await this.inquiryRepo.find({
        where: [
          { buyer_org_id: actor.organization_id, supplier_org_id: In(foreignOrgIds) },
          { supplier_org_id: actor.organization_id, buyer_org_id: In(foreignOrgIds) },
        ],
        select: ['buyer_org_id', 'supplier_org_id'],
      });
      for (const inquiry of inquiries) {
        if (inquiry.buyer_org_id === actor.organization_id) {
          allowedOrgIds.add(inquiry.supplier_org_id);
        } else if (inquiry.supplier_org_id === actor.organization_id) {
          allowedOrgIds.add(inquiry.buyer_org_id);
        }
      }
    }

    const blocked = foreignOrgIds.filter((orgId) => !allowedOrgIds.has(orgId));
    if (blocked.length > 0) {
      throw new ForbiddenException(
        'You can only start conversations with your own organisation, accepted connections, or organisations you have exchanged inquiries with',
      );
    }
  }

  // ============================================================
  // Conversation Operations
  // ============================================================

  async createConversation(dto: CreateConversationDto): Promise<Conversation> {
    const type = requireEnum(dto.type, 'type', ['direct', 'group'] as const);
    const name =
      type === 'group'
        ? requireString(dto.name, 'name', { min: 1, max: 300, required: true })
        : requireString(dto.name, 'name', { max: 300 });
    const participantIds = Array.isArray(dto.participantIds)
      ? Array.from(new Set(dto.participantIds))
      : [];
    if (type === 'direct' && participantIds.length !== 1) {
      // A direct conversation is exactly two people (creator + one peer).
      throw new ForbiddenException(
        'A direct conversation requires exactly one other participant',
      );
    }
    await this.assertUsersExist([dto.createdBy, ...participantIds]);
    await this.assertParticipantsAllowed(dto.createdBy, participantIds);
    const allParticipantIds = [...new Set([dto.createdBy, ...participantIds])];
    if (type === 'direct' && allParticipantIds.length !== 2)
      throw new ForbiddenException('A direct conversation requires two different users');
    const pair = type === 'direct' ? [...allParticipantIds].sort().join(':') : null;
    const findPair = () => this.conversationRepo.findOne({ where: { direct_pair_key: pair } });
    if (pair) {
      const existing = await findPair();
      if (existing) return existing;
    }
    try {
      return await this.conversationRepo.manager.transaction(async manager => {
        const conversations = manager.getRepository(Conversation);
        const participants = manager.getRepository(ConversationParticipant);
        const saved = await conversations.save(conversations.create({
          type, name, organization_id: dto.organizationId, created_by: dto.createdBy,
          description: dto.description, metadata: dto.metadata, direct_pair_key: pair,
        }));
        await participants.save(allParticipantIds.map(userId => participants.create({
          conversation_id: saved.id, user_id: userId,
          role: userId === dto.createdBy ? 'admin' : 'member',
        })));
        return saved;
      });
    } catch (error) {
      const code = (error as any)?.code || (error as any)?.driverError?.code;
      if (pair && ['23505', 'SQLITE_CONSTRAINT_UNIQUE'].includes(code)) {
        const existing = await findPair();
        if (existing) return existing;
      }
      throw error;
    }
  }

  async getConversation(id: string, userId?: string): Promise<any> {
    if (userId) await this.assertParticipant(id, userId);
    const conv = await this.conversationRepo.findOne({
      where: { id },
      relations: ['participants'],
    });
    if (!conv) throw new NotFoundException('Conversation not found');

    const lastMessage = await this.messageRepo.findOne({
      where: { conversation_id: id },
      order: { created_at: 'DESC' },
    });

    return {
      ...conv,
      last_message: lastMessage ? this.serializeMessage(lastMessage) : null,
    };
  }

  async getUserConversations(
    userId: string,
    type?: string,
    archived = false,
  ): Promise<ConversationParticipant[]> {
    const where: any = { user_id: userId, is_active: true };
    if (type) where.conversation = { type };
    const memberships = await this.participantRepo.find({
      where,
      relations: ['conversation', 'conversation.participants'],
      order: { created_at: 'DESC' },
      take: 100,
    });
    // Archived threads are hidden for this member only; pinned threads sort
    // first. Both flags live on the participant row.
    const visibleMemberships = memberships
      .filter((membership) => Boolean(membership.is_archived) === archived)
      .sort((a, b) => {
        const pinned =
          Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned));
        if (pinned !== 0) return pinned;
        const aTime = new Date(
          a.conversation?.updated_at || a.created_at,
        ).getTime();
        const bTime = new Date(
          b.conversation?.updated_at || b.created_at,
        ).getTime();
        return bTime - aTime;
      });
    const conversationIds = visibleMemberships
      .map((membership) => membership.conversation_id)
      .filter(Boolean);
    if (conversationIds.length === 0) return visibleMemberships;

    // Return the chat sidebar in bounded queries: the old UI had to fetch each
    // conversation and each participant profile separately (2+N requests).
    const activeParticipantIds = Array.from(
      new Set(
        visibleMemberships.flatMap((membership) =>
          (membership.conversation?.participants || [])
            .filter((participant) => participant.is_active)
            .map((participant) => participant.user_id),
        ),
      ),
    );
    const [lastMessages, participantUsers] = await Promise.all([
      this.messageRepo
        .createQueryBuilder('message')
        .where('message.conversation_id IN (:...conversationIds)', {
          conversationIds,
        })
        .andWhere(
          'message.created_at = (SELECT MAX(latest.created_at) FROM chat_messages latest WHERE latest.conversation_id = message.conversation_id)',
        )
        .getMany(),
      activeParticipantIds.length
        ? this.userRepo.find({
            where: {
              id: In(activeParticipantIds),
            },
            select: [
              'id',
              'email',
              'first_name',
              'last_name',
              'role',
              'avatar_url',
            ],
          })
        : Promise.resolve([]),
    ]);
    const lastMessageByConversation = new Map<string, Message>();
    for (const message of lastMessages) {
      const current = lastMessageByConversation.get(message.conversation_id);
      if (
        !current ||
        new Date(message.created_at) > new Date(current.created_at)
      ) {
        lastMessageByConversation.set(message.conversation_id, message);
      }
    }
    const userById = new Map(
      participantUsers.map((participant) => [participant.id, participant]),
    );
    for (const membership of visibleMemberships) {
      if (!membership.conversation) continue;
      membership.conversation.participants = (
        membership.conversation.participants || []
      )
        .filter((participant) => participant.is_active)
        .map((participant) => ({
          ...participant,
          user: userById.get(participant.user_id) || null,
        }));
      const lastMessage = lastMessageByConversation.get(
        membership.conversation_id,
      );
      (membership.conversation as any).last_message = lastMessage
        ? this.serializeMessage(lastMessage)
        : null;
    }
    return visibleMemberships;
  }

  async addParticipants(
    conversationId: string,
    userIds: string[],
    actorId: string,
  ): Promise<void> {
    const actor = await this.assertParticipant(conversationId, actorId);
    const conversation = await this.conversationRepo.findOneBy({ id: conversationId });
    if (conversation?.type === 'direct') throw new ForbiddenException('Direct conversations cannot add participants');
    if (actor.role !== 'admin') {
      throw new ForbiddenException(
        'Only a conversation admin can add participants',
      );
    }
    const requested = Array.isArray(userIds) ? userIds : [];
    await this.assertUsersExist(requested);
    await this.assertParticipantsAllowed(actorId, requested);
    const existing = await this.participantRepo.find({
      where: requested.map((userId) => ({
        conversation_id: conversationId,
        user_id: userId,
      })),
    });
    const existingUserIds = new Set(existing.map((p) => p.user_id));

    const newParticipants = requested
      .filter((userId) => !existingUserIds.has(userId))
      .map((userId) =>
        this.participantRepo.create({
          conversation_id: conversationId,
          user_id: userId,
          role: 'member',
          // A new member should not inherit the entire history as unread.
          last_read_at: new Date(),
        }),
      );

    if (newParticipants.length > 0) {
      await this.participantRepo.save(newParticipants);
    }
  }

  async removeParticipant(
    conversationId: string,
    userId: string,
    actorId: string,
  ): Promise<void> {
    const actor = await this.assertParticipant(conversationId, actorId);
    if (actorId !== userId && actor.role !== 'admin') {
      throw new ForbiddenException(
        'Only a conversation admin can remove other participants',
      );
    }
    await this.removeConversationMember(conversationId, userId);
  }

  private async removeConversationMember(conversationId: string, userId: string) {
    await this.conversationRepo.manager.transaction(async manager => {
      const conversations = manager.getRepository(Conversation);
      const conv = await conversations.findOne({ where: { id: conversationId },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
      if (!conv) throw new NotFoundException('Conversation not found');
      if (conv.type === 'direct') await conversations.update(conv.id, { direct_pair_key: null });
      await manager.getRepository(ConversationParticipant).delete({ conversation_id: conversationId, user_id: userId });
    });
  }

  // ============================================================
  // Message Operations
  // ============================================================

  private async findMessageRequest(repo: Repository<Message>, dto: SendMessageDto, hash: string) {
    const existing = await repo.createQueryBuilder('m').addSelect('m.request_hash')
      .where('m.conversation_id = :conversation AND m.sender_id = :sender AND m.client_request_id = :request', {
        conversation: dto.conversationId, sender: dto.senderId, request: dto.clientRequestId,
      }).getOne();
    if (!existing) return null;
    if (existing.request_hash !== hash) throw new ConflictException('Message request ID was used with different content');
    delete existing.request_hash;
    return this.serializeMessage(existing);
  }

  async sendMessage(dto: SendMessageDto): Promise<Message> {
    await this.assertParticipant(dto.conversationId, dto.senderId);
    if (dto.clientRequestId !== undefined && dto.clientRequestId !== null) {
      requireUuid(dto.clientRequestId, 'client_request_id');
    }
    const rawAttachments = Array.isArray(dto.attachments)
      ? dto.attachments
      : [];
    if (rawAttachments.length > 10) {
      throw new BadRequestException('A message can carry up to 10 attachments');
    }
    const attachments = await resolveChatAttachments(this.messageRepo.manager, dto.senderId, rawAttachments);
    const content = requireString(dto.content, 'content', { max: 20000 });
    if (!content && attachments.length === 0) {
      throw new BadRequestException(
        'A message needs text content or at least one attachment',
      );
    }
    const messageType = requireEnum(dto.messageType || 'text', 'message_type', ['text', 'image', 'file', 'voice'] as const);
    const hash = dto.clientRequestId ? createHash('sha256')
      .update(JSON.stringify({ content: content || '', messageType, attachments })).digest('hex') : null;
    let saved: Message;
    try {
      const result = await this.messageRepo.manager.transaction(async manager => {
        // Membership changes lock the conversation first. Use the same lock
        // order before locking participant rows and updating the conversation.
        const conversation = await manager.getRepository(Conversation).findOne({
          where: { id: dto.conversationId },
          ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}),
        });
        if (!conversation) throw new NotFoundException('Conversation not found');
        const participant = await manager.getRepository(ConversationParticipant).findOne({
          where: { conversation_id: dto.conversationId, user_id: dto.senderId, is_active: true },
          ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_read' as const } } : {}),
        });
        if (!participant) throw new NotFoundException('Conversation not found');
        const repo = manager.getRepository(Message);
        if (dto.clientRequestId && hash) {
          const existing = await this.findMessageRequest(repo, dto, hash);
          if (existing) {
            if (dto.draft) await manager.getRepository(ChatMessageDraft).delete({ id: dto.draft.id,
              revision: dto.draft.revision, conversation_id: dto.conversationId, user_id: dto.senderId,
              request_id: dto.clientRequestId });
            return { message: existing, created: false, notifications: [] as ChatNotification[] };
          }
        }
        const drafts = manager.getRepository(ChatMessageDraft);
        if (dto.draft) {
          const draft = await drafts.findOne({ where: { id: dto.draft.id, revision: dto.draft.revision,
            conversation_id: dto.conversationId, user_id: dto.senderId, request_id: dto.clientRequestId },
            ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
          if (!draft) throw new ConflictException('Draft changed. Reload before sending.');
        }
        const message = await repo.save(repo.create({
          conversation_id: dto.conversationId, sender_id: dto.senderId,
          content: content || '', message_type: messageType, attachments,
          client_request_id: dto.clientRequestId || null, request_hash: hash,
        }));
        if (dto.draft) await drafts.delete({ id: dto.draft.id, revision: dto.draft.revision });
        await manager.getRepository(Conversation).update(dto.conversationId, { updated_at: new Date() });
        const participants = await manager.getRepository(ConversationParticipant).find({
          where: { conversation_id: dto.conversationId, is_active: true },
          order: { id: 'ASC' },
          ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_read' as const } } : {}),
        });
        const recipients = participants.filter(p => p.user_id !== dto.senderId &&
          !(p.is_muted && (!p.mute_until || new Date(p.mute_until).getTime() > Date.now())));
        const notificationRepo = manager.getRepository(ChatNotification);
        const notifications = recipients.length ? await notificationRepo.save(recipients.map(p =>
          notificationRepo.create({
            user_id: p.user_id, type: 'new_message', title: 'New Message',
            body: 'You have a new message in a conversation', priority: 'normal',
            action_data: { conversation_id: dto.conversationId, message_id: message.id },
          }),
        )) : [];
        delete message.request_hash;
        return { message, created: true, notifications };
      });
      if (!result.created) return result.message;
      saved = result.message;
      for (const notification of result.notifications) {
        try { this.realtime.emitNotification(notification.user_id, notification); }
        catch { /* Persisted notifications remain available through polling. */ }
      }
    } catch (error: any) {
      const code = String(error?.driverError?.code || error?.code || '');
      if (!dto.clientRequestId || !hash || (code !== '23505' && !code.includes('CONSTRAINT'))) throw error;
      await this.assertParticipant(dto.conversationId, dto.senderId);
      const existing = await this.findMessageRequest(this.messageRepo, dto, hash);
      if (!existing) throw error;
      if (dto.draft) {
        await this.messageRepo.manager.getRepository(ChatMessageDraft).delete({
          id: dto.draft.id,
          revision: dto.draft.revision,
        });
      }
      return existing;
    }

    // Stream the message itself to everyone joined on the conversation room.
      // The sender name/avatar is denormalised so the UI can render the event
      // without an extra round-trip.
    try {
        const sender = await this.userRepo.findOne({
          where: { id: dto.senderId },
          select: ['id', 'first_name', 'last_name', 'avatar_url'],
        });
        this.realtime.emitNewMessage(dto.conversationId, {
          ...saved,
          sender_name: sender
            ? `${sender.first_name ?? ''} ${sender.last_name ?? ''}`.trim()
            : null,
          sender_avatar_url: sender?.avatar_url ?? null,
        });
    } catch {
      /* realtime is best-effort; HTTP polling still covers it */
    }

    return saved;
  }

  async getMessages(
    conversationId: string,
    page = 1,
    limit = 50,
    userId?: string,
  ): Promise<Message[]> {
    if (userId) await this.assertParticipant(conversationId, userId);
    const safePage = Math.max(
      1,
      Number.isFinite(Number(page)) ? Math.floor(Number(page)) : 1,
    );
    const safeLimit = Math.min(
      100,
      Math.max(
        1,
        Number.isFinite(Number(limit)) ? Math.floor(Number(limit)) : 50,
      ),
    );
    return (
      await this.messageRepo.find({
        where: { conversation_id: conversationId },
        order: { created_at: 'DESC', id: 'DESC' },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
      })
    ).map((message) => this.serializeMessage(message));
  }

  /**
   * Normalise legacy attachment rows on read: old clients stored a JSON string
   * inside the JSON column and multipart names arrived latin1-mangled.
   */
  private serializeMessage(message: Message): Message {
    if (message.attachments === undefined || message.attachments === null) {
      return message;
    }
    let stored: any = message.attachments;
    if (typeof stored === 'string') {
      try {
        stored = JSON.parse(stored);
      } catch {
        stored = [];
      }
    }
    if (!Array.isArray(stored)) stored = [];
    message.attachments = stored
      .filter((item: any) => item && typeof item === 'object')
      .map((item: any) => {
        const { name, url, size, mimetype, ...rest } = item;
        return {
          ...rest,
          file_name:
            decodeUploadFilename(item.file_name || name) || 'attachment',
          file_url: item.file_url || url,
          file_size: item.file_size ?? size,
          mime_type: item.mime_type || mimetype,
        };
      });
    return message;
  }

  async editMessage(
    messageId: string,
    content: string,
    userId: string,
  ): Promise<Message> {
    const clean = requireString(content, 'content', { required: true, min: 1, max: 20000 });
    const msg = await this.assertMessageOwner(messageId, userId);
    if (msg.is_deleted) {
      throw new BadRequestException('Deleted messages cannot be edited');
    }
    await this.messageRepo.update(msg.id, { content: clean, is_edited: true });
    return this.messageRepo.findOneByOrFail({ id: msg.id });
  }

  async deleteMessage(messageId: string, userId: string): Promise<void> {
    await this.assertMessageOwner(messageId, userId);
    await this.messageRepo.update(messageId, {
      is_deleted: true,
      deleted_at: new Date(),
      content: '[Message deleted]',
    });
  }

  // ============================================================
  // Message Read Status
  // ============================================================

  async markMessagesAsRead(
    conversationId: string,
    userId: string,
    messageId?: string,
  ): Promise<void> {
    await this.assertParticipant(conversationId, userId);
    if (messageId != null) requireUuid(messageId, 'message_id');
    const message = await this.messageRepo.findOne({
      where: { conversation_id: conversationId, ...(messageId ? { id: messageId } : {}) },
      select: ['id'],
      order: { created_at: 'DESC', id: 'DESC' },
    });
    if (!message) {
      if (messageId) throw new NotFoundException('Message not found');
      return;
    }
    // Compare database timestamps directly to retain sub-millisecond precision.
    // The ID breaks ties and prevents delayed requests from moving the cursor back.
    const timestamp = '(SELECT created_at FROM chat_messages WHERE id = :messageId AND conversation_id = :conversationId)';
    await this.participantRepo.createQueryBuilder().update(ConversationParticipant)
      .set({ last_read_at: () => timestamp, last_read_message_id: message.id })
      .where('conversation_id = :conversationId AND user_id = :userId AND is_active = :active')
      .andWhere(`(last_read_at IS NULL OR last_read_at < ${timestamp} OR
        (last_read_at = ${timestamp} AND last_read_message_id IS NOT NULL AND last_read_message_id < :messageId))`)
      .setParameters({ conversationId, userId, active: true, messageId: message.id })
      .execute();
  }

  async getUnreadCount(userId: string): Promise<{
    total: number;
    conversations: { conversation_id: string; unread_count: number }[];
  }> {
    const rawCounts = await this.messageRepo.createQueryBuilder('m')
      .innerJoin(ConversationParticipant, 'p',
        'p.conversation_id = m.conversation_id AND p.user_id = :userId AND p.is_active = :active',
        { userId, active: true })
      .select('m.conversation_id', 'conversation_id').addSelect('COUNT(*)', 'unread_count')
      .where('m.sender_id != :senderId', { senderId: userId })
      .andWhere('m.is_deleted = :deleted', { deleted: false })
      .andWhere('(p.last_read_at IS NULL OR m.created_at > p.last_read_at OR ' +
        '(m.created_at = p.last_read_at AND p.last_read_message_id IS NOT NULL AND m.id > p.last_read_message_id))')
      .groupBy('m.conversation_id').getRawMany();
    const conversations = rawCounts.map((row: any) => ({
      conversation_id: row.conversation_id, unread_count: Number(row.unread_count),
    }));
    const total = conversations.reduce((sum, row) => sum + row.unread_count, 0);
    return { total, unread_count: total, conversations } as any;
  }

  async createNotification(data: {
    user_id: string;
    type: string;
    title: string;
    body: string;
    priority?: string;
    action_data?: Record<string, any>;
  }): Promise<ChatNotification> {
    const notification = this.notificationRepo.create(data);
    return this.notificationRepo.save(notification);
  }

  async getUserNotifications(
    userId: string,
    unreadOnly = false,
  ): Promise<ChatNotification[]> {
    const where: any = { user_id: userId };
    if (unreadOnly) where.is_read = false;
    return this.notificationRepo.find({
      where,
      order: { created_at: 'DESC' },
    });
  }

  async markAsRead(notificationId: string, userId: string): Promise<void> {
    const result = await this.notificationRepo.update(
      { id: notificationId, user_id: userId },
      {
        is_read: true,
        read_at: new Date(),
      },
    );
    // Updates on a non-existent or foreign notification affect zero rows.
    // Reporting success here made clients believe a notification had been
    // consumed when nothing existed.
    if (!result.affected) {
      throw new NotFoundException('Notification not found');
    }
  }

  async markAllAsRead(userId: string): Promise<void> {
    await this.notificationRepo.update(
      { user_id: userId, is_read: false },
      { is_read: true, read_at: new Date() },
    );
  }

  // ============================================================
  // Direct Messages
  // ============================================================

  async getOrCreateDM(userId1: string, userId2: string): Promise<Conversation> {
    if (userId1 === userId2) {
      throw new ForbiddenException('Cannot create a direct chat with yourself');
    }
    await this.assertUsersExist([userId1, userId2]);
    await this.assertParticipantsAllowed(userId1, [userId2]);
    return this.createConversation({
      type: 'direct',
      createdBy: userId1,
      participantIds: [userId2],
    });
  }

  // ============================================================
  // Trust & Safety: user-submitted conversation reports
  // ============================================================

  async createChatReport(
    conversationId: string,
    reporterUserId: string,
    payload: { reason: string; details?: string; message_id?: string },
  ): Promise<ChatReport> {
    await this.assertParticipant(conversationId, reporterUserId);

    const reason = requireEnum(payload.reason, 'reason', [
      'harassment',
      'spam',
      'fraud',
      'inappropriate',
      'impersonation',
      'other',
    ] as const);
    const details =
      typeof payload.details === 'string'
        ? payload.details.trim().slice(0, 2000)
        : null;

    let reportedUserId: string | null = null;
    let messageId: string | null = null;
    if (payload.message_id) {
      const message = await this.getMessageForUser(
        payload.message_id,
        reporterUserId,
      );
      if (message.conversation_id !== conversationId) {
        throw new BadRequestException(
          'Reported message does not belong to this conversation',
        );
      }
      messageId = message.id;
      if (message.sender_id !== reporterUserId) {
        reportedUserId = message.sender_id;
      }
    }

    const participants = await this.participantRepo.find({
      where: { conversation_id: conversationId, is_active: true },
    });
    const otherIds = participants
      .map((participant) => participant.user_id)
      .filter((id) => id !== reporterUserId);
    const reportedUsers = otherIds.length
      ? await this.userRepo.find({
          where: { id: In(otherIds) },
          select: ['id', 'organization_id'],
        })
      : [];
    if (!reportedUserId && reportedUsers.length === 1) {
      reportedUserId = reportedUsers[0].id;
    }

    const reporter = await this.userRepo.findOne({
      where: { id: reporterUserId },
      select: ['id', 'organization_id'],
    });
    const reporterOrgId = reporter?.organization_id || null;
    const reportedOrgId =
      reportedUsers.find(
        (candidate) =>
          candidate.organization_id &&
          candidate.organization_id !== reporterOrgId,
      )?.organization_id ||
      reportedUsers[0]?.organization_id ||
      null;

    const duplicate = await this.reportRepo.findOne({
      where: {
        reporter_user_id: reporterUserId,
        conversation_id: conversationId,
        status: 'pending',
      },
    });
    if (duplicate) {
      throw new BadRequestException(
        'You already have a pending report for this conversation',
      );
    }

    const report = await this.reportRepo.save(
      this.reportRepo.create({
        reporter_user_id: reporterUserId,
        reporter_org_id: reporterOrgId,
        reported_org_id: reportedOrgId,
        reported_user_id: reportedUserId,
        conversation_id: conversationId,
        message_id: messageId,
        reason,
        details,
        status: 'pending',
      }),
    );

    if (reporterOrgId) {
      await this.auditService.log({
        organization_id: reporterOrgId,
        actor_user_id: reporterUserId,
        action: 'chat_report.submitted',
        resource_type: 'chat_report',
        resource_id: report.id,
        metadata: {
          conversation_id: conversationId,
          reported_org_id: reportedOrgId,
          reason,
        },
      });
    }

    this.logger.warn(
      `Chat report ${report.id} filed by ${reporterUserId} against conversation ${conversationId} (${reason})`,
    );

    return report;
  }

  // ============================================================
  // Reactions
  // ============================================================

  private normalizeReactionEmoji(emoji: string): string {
    const value = typeof emoji === 'string' ? emoji.trim() : '';
    // Emoji sequences (including ZWJ families and skin tones) fit comfortably
    // in 16 code units; anything longer is not a reaction.
    if (!value || value.length > 16) {
      throw new BadRequestException('Reaction emoji is invalid');
    }
    return value;
  }

  async addReaction(
    messageId: string,
    userId: string,
    emoji: string,
  ): Promise<Message> {
    return this.changeReaction(messageId, userId, emoji, true);
  }

  async removeReaction(
    messageId: string,
    userId: string,
    emoji: string,
  ): Promise<Message> {
    return this.changeReaction(messageId, userId, emoji, false);
  }

  private async changeReaction(messageId: string, userId: string, emoji: string, add: boolean): Promise<Message> {
    const reaction = this.normalizeReactionEmoji(emoji);
    const saved = await this.messageRepo.manager.transaction(async manager => {
      const messages = manager.getRepository(Message);
      const msg = await messages.findOne({ where: { id: messageId },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
      if (!msg) throw new NotFoundException('Message not found');
      const participant = await manager.getRepository(ConversationParticipant).findOne({
        where: { conversation_id: msg.conversation_id, user_id: userId, is_active: true },
      });
      if (!participant) throw new NotFoundException('Conversation not found');
      if (msg.is_deleted) throw new ConflictException('Deleted messages cannot receive reactions');
      const reactions = Array.isArray(msg.reactions) ? msg.reactions : [];
      const index = reactions.findIndex(r => r.emoji === reaction);
      if (add && index < 0) reactions.push({ emoji: reaction, user_ids: [userId], count: 1 });
      else if (index >= 0) {
        const ids = new Set<string>(reactions[index].user_ids);
        if (add) ids.add(userId); else ids.delete(userId);
        if (!ids.size) reactions.splice(index, 1);
        else { reactions[index].user_ids = [...ids]; reactions[index].count = ids.size; }
      }
      await messages.update(msg.id, { reactions });
      msg.reactions = reactions;
      return msg;
    });
    try {
      this.realtime.emitMessageUpdated(saved.conversation_id, saved);
    } catch {
      /* realtime is best-effort */
    }
    return saved;
  }

  // ============================================================
  // Typing Indicators
  // ============================================================

  async setTyping(
    conversationId: string,
    userId: string,
  ): Promise<{ typing: boolean; expires_in_seconds: number }> {
    const expiresAt = new Date(Date.now() + 10 * 1000);
    const result = await this.participantRepo.update(
      { conversation_id: conversationId, user_id: userId, is_active: true },
      { last_typing_at: expiresAt },
    );
    if (!result.affected) {
      throw new NotFoundException('Conversation not found');
    }
    return { typing: true, expires_in_seconds: 10 };
  }

  async getTypingParticipants(
    conversationId: string,
    userId?: string,
  ): Promise<{ user_id: string; expires_at: string }[]> {
    if (userId) await this.assertParticipant(conversationId, userId);
    const cutoff = new Date(Date.now() - 10 * 1000);
    const participants = await this.participantRepo
      .createQueryBuilder('p')
      .where('p.conversation_id = :convId', { convId: conversationId })
      .andWhere('p.last_typing_at > :cutoff', { cutoff })
      .getMany();
    return participants.map((p) => ({
      user_id: p.user_id,
      expires_at: (p as any).last_typing_at,
    }));
  }

  // ============================================================
  // File Attachments
  // ============================================================

  /**
   * Only accept files produced by `POST /private/chat/upload`. Free-form URLs
   * in a message body would let a client point the thread at external or
   * executable resources.
   */
  private normalizeAttachment(attachment: any) {
    const fileUrl =
      typeof attachment?.file_url === 'string'
        ? attachment.file_url.trim()
        : '';
    if (!/^\/uploads\/chat\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(fileUrl) || fileUrl.includes('..')) {
      throw new BadRequestException(
        'Attachment must reference an uploaded chat file',
      );
    }
    const fileName =
      typeof attachment?.file_name === 'string'
        ? attachment.file_name
            .replace(/[\\/\r\n]/g, ' ')
            .trim()
            .slice(0, 255)
        : 'attachment';
    const fileSize = Number(attachment?.file_size);
    const mimeType =
      typeof attachment?.mime_type === 'string'
        ? attachment.mime_type.trim().slice(0, 150)
        : '';
    return {
      file_name: fileName || 'attachment',
      file_url: fileUrl,
      file_size: Number.isFinite(fileSize) && fileSize >= 0 ? fileSize : 0,
      mime_type: mimeType,
    };
  }

  async registerUpload(owner: string, file: {
    file_url: string; file_name: string; file_size: number; mime_type: string;
  }) {
    if (!owner) throw new BadRequestException('Upload owner required');
    const normalized = this.normalizeAttachment(file);
    await this.messageRepo.manager.getRepository(ChatUpload).save({
      ...normalized, owner_user_id: owner,
    });
    return normalized;
  }

  private async resolveOwnedAttachment(owner: string, attachment: any) {
    return (await resolveChatAttachments(this.messageRepo.manager, owner, [attachment]))[0];
  }

  async addAttachment(
    messageId: string,
    attachment: {
      file_name: string;
      file_url: string;
      file_size?: number;
      mime_type?: string;
    },
    userId?: string,
  ): Promise<Message> {
    // Attachments belong to the message author; other participants may read
    // them but must not inject files into someone else's message.
    if (!userId) throw new ForbiddenException('Attachment owner required');
    return this.messageRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(Message);
      const query = repo.createQueryBuilder('m').where('m.id = :id', { id: messageId });
      if (manager.connection.options.type === 'postgres') query.setLock('pessimistic_write');
      const msg = await query.getOne();
      if (!msg) throw new NotFoundException('Message not found');
      await this.assertParticipant(msg.conversation_id, userId);
      if (msg.sender_id !== userId) {
        throw new ForbiddenException('You can only modify your own messages');
      }
      let attachments: any[] = [];
      if (Array.isArray(msg.attachments)) {
        attachments = [...msg.attachments];
      } else if (typeof msg.attachments === 'string') {
        try {
          const parsed = JSON.parse(msg.attachments);
          attachments = Array.isArray(parsed) ? parsed : [];
        } catch {
          attachments = [];
        }
      }
      if (attachments.length >= 10) {
        throw new BadRequestException(
          'A message can hold at most 10 attachments',
        );
      }
      const owned = (await resolveChatAttachments(manager, userId, [attachment]))[0];
      attachments.push({
        ...owned,
        uploaded_at: new Date(),
      });
      msg.attachments = attachments;
      return repo.save(msg);
    });
  }

  async getAttachments(messageId: string, userId?: string): Promise<any[]> {
    const msg = await this.messageRepo.findOne({ where: { id: messageId } });
    if (!msg) throw new NotFoundException('Message not found');
    if (userId) await this.assertParticipant(msg.conversation_id, userId);
    return this.serializeMessage(msg).attachments || [];
  }

  // ============================================================
  // Mentions
  // ============================================================

  async addMentions(
    conversationId: string,
    messageId: string,
    userIds: string[],
    actorId?: string,
  ): Promise<any[]> {
    if (actorId) await this.assertParticipant(conversationId, actorId);
    const message = await this.messageRepo.findOne({
      where: { id: messageId, conversation_id: conversationId },
    });
    if (!message) throw new NotFoundException('Message not found');

    // Only participants of this conversation can be mentioned; this prevents
    // notification spam towards arbitrary users in other organisations.
    const requested = Array.from(
      new Set((Array.isArray(userIds) ? userIds : []).filter(Boolean)),
    );
    const participants = requested.length
      ? await this.participantRepo.find({
          where: {
            conversation_id: conversationId,
            user_id: In(requested),
            is_active: true,
          },
          select: ['user_id'],
        })
      : [];
    const allowed = new Set(participants.map((p) => p.user_id));

    // Reject the whole request rather than silently dropping unknown users:
    // a client that thinks it notified somebody must not be misled.
    const rejected = requested.filter((userId) => !allowed.has(userId));
    if (rejected.length > 0) {
      throw new BadRequestException(
        'Mentions must reference active participants of this conversation',
      );
    }

    const mentions = [];
    for (const userId of requested) {
      const mention = this.notificationRepo.create({
        user_id: userId,
        type: 'mention',
        title: 'You were mentioned',
        body: 'You were mentioned in a conversation',
        priority: 'normal',
        action_data: { conversation_id: conversationId, message_id: messageId },
      } as any);
      const saved = await this.notificationRepo.save(mention);
      mentions.push(saved);
    }
    return mentions;
  }

  async getMyMentions(
    userId: string,
    unreadOnly = false,
  ): Promise<ChatNotification[]> {
    const where: any = { user_id: userId, type: 'mention' };
    if (unreadOnly) where.is_read = false;
    return this.notificationRepo.find({ where, order: { created_at: 'DESC' } });
  }

  // ============================================================
  // Read Receipts
  // ============================================================

  async getReadReceipts(
    messageId: string,
    userId?: string,
  ): Promise<{ user_id: string; read_at: string }[]> {
    const message = await this.messageRepo.findOne({ where: { id: messageId } });
    if (!message) throw new NotFoundException('Message not found');
    if (userId) await this.assertParticipant(message.conversation_id, userId);
    const timestamp = '(SELECT created_at FROM chat_messages WHERE id = :messageId)';
    const participants = await this.participantRepo.createQueryBuilder('p')
      .select(['p.user_id', 'p.last_read_at'])
      .where('p.conversation_id = :conversationId AND p.is_active = :active', {
        conversationId: message.conversation_id, active: true, messageId,
      })
      .andWhere(`(p.last_read_at > ${timestamp} OR
        (p.last_read_at = ${timestamp} AND (p.last_read_message_id IS NULL OR p.last_read_message_id >= :messageId)))`)
      .getMany();
    return participants.map(p => ({ user_id: p.user_id, read_at: p.last_read_at as unknown as string }));
  }

  async getConversationReadStatus(
    conversationId: string,
    userId?: string,
  ): Promise<any[]> {
    if (userId) await this.assertParticipant(conversationId, userId);
    return this.participantRepo.find({
      where: { conversation_id: conversationId, is_active: true },
      select: ['user_id', 'last_read_at'],
    });
  }

  // ============================================================
  // Message Search
  // ============================================================

  async searchMessages(
    userId: string,
    query: string,
    conversationId?: string,
  ): Promise<Message[]> {
    if (!query || !query.trim()) return [];

    // Only search conversations the caller participates in. The previous
    // implementation queried a non-existent `conversations` table (the real
    // table is `chat_conversations`).
    const qb = this.messageRepo
      .createQueryBuilder('m')
      .innerJoin(
        ConversationParticipant,
        'p',
        'p.conversation_id = m.conversation_id AND p.user_id = :userId AND p.is_active = :active',
        { userId, active: true },
      )
      .where('m.is_deleted = :isDeleted', { isDeleted: false })
      .andWhere('m.content LIKE :query', { query: `%${query.trim()}%` });
    if (conversationId) {
      qb.andWhere('m.conversation_id = :convId', { convId: conversationId });
    }
    return qb.orderBy('m.created_at', 'DESC').take(50).getMany();
  }

  // ============================================================
  // Group / Conversation Management
  // ============================================================

  async updateConversation(
    id: string,
    updates: {
      name?: string;
      description?: string;
      avatar_url?: string;
      settings?: any;
    },
    actorId?: string,
  ): Promise<Conversation> {
    if (actorId) {
      const participant = await this.assertParticipant(id, actorId);
      if (participant.role !== 'admin') {
        throw new ForbiddenException(
          'Only a conversation admin can update the conversation',
        );
      }
    }
    const conv = await this.conversationRepo.findOne({ where: { id } });
    if (!conv) throw new NotFoundException('Conversation not found');
    if (updates.name !== undefined) conv.name = updates.name;
    if (updates.description !== undefined)
      conv.description = updates.description;
    if (updates.avatar_url !== undefined)
      (conv as any).avatar_url = updates.avatar_url;
    if (updates.settings !== undefined)
      (conv as any).settings = {
        ...(conv as any).settings,
        ...updates.settings,
      };
    return this.conversationRepo.save(conv);
  }

  async archiveConversation(
    id: string,
    userId?: string,
  ): Promise<Conversation> {
    if (userId) {
      await this.assertParticipant(id, userId);
      await this.participantRepo.update(
        { conversation_id: id, user_id: userId },
        { is_archived: true },
      );
    } else {
      await this.conversationRepo.update(id, { is_archived: true });
    }
    return this.getConversation(id, userId);
  }

  async unarchiveConversation(
    id: string,
    userId?: string,
  ): Promise<Conversation> {
    if (userId) {
      await this.assertParticipant(id, userId);
      await this.participantRepo.update(
        { conversation_id: id, user_id: userId },
        { is_archived: false },
      );
    } else {
      await this.conversationRepo.update(id, { is_archived: false });
    }
    return this.getConversation(id, userId);
  }

  async pinConversation(id: string, userId?: string): Promise<Conversation> {
    if (userId) {
      await this.assertParticipant(id, userId);
      await this.participantRepo.update(
        { conversation_id: id, user_id: userId },
        { is_pinned: true },
      );
    } else {
      await this.conversationRepo.update(id, { is_pinned: true });
    }
    return this.getConversation(id, userId);
  }

  async muteConversation(
    id: string,
    durationMinutes: number,
    userId?: string,
  ): Promise<any> {
    if (userId) await this.assertParticipant(id, userId);
    const muteUntil =
      durationMinutes > 0
        ? new Date(Date.now() + durationMinutes * 60 * 1000)
        : null;
    if (userId) {
      await this.participantRepo.update(
        { conversation_id: id, user_id: userId },
        { is_muted: durationMinutes > 0, mute_until: muteUntil },
      );
    } else {
      await this.conversationRepo.update(id, { mute_until: muteUntil });
    }
    return { muted: durationMinutes > 0, mute_until: muteUntil };
  }

  async unpinConversation(id: string, userId: string): Promise<any> {
    await this.assertParticipant(id, userId);
    await this.participantRepo.update({ conversation_id: id, user_id: userId }, { is_pinned: false });
    return this.getConversation(id, userId);
  }

  async leaveConversation(
    id: string,
    userId: string,
  ): Promise<{ message: string }> {
    await this.assertParticipant(id, userId);
    await this.removeConversationMember(id, userId);
    return { message: 'Left conversation successfully' };
  }

  // ============================================================
  // Pinned Messages
  // ============================================================

  async pinMessage(
    conversationId: string,
    messageId: string,
    pinnedBy: string,
  ): Promise<any> {
    if (!pinnedBy) throw new ForbiddenException('A user is required');
    return this.changeMessagePin(conversationId, messageId, pinnedBy, true);
  }

  async unpinMessage(
    conversationId: string,
    messageId: string,
    userId?: string,
  ): Promise<any> {
    if (!userId) throw new ForbiddenException('A user is required');
    return this.changeMessagePin(conversationId, messageId, userId, false);
  }

  private async changeMessagePin(conversationId: string, messageId: string, userId: string, pin: boolean) {
    return this.conversationRepo.manager.transaction(async manager => {
      const conversations = manager.getRepository(Conversation);
      const conv = await conversations.findOne({ where: { id: conversationId },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
      const participant = await manager.getRepository(ConversationParticipant).findOne({
        where: { conversation_id: conversationId, user_id: userId, is_active: true },
      });
      if (!conv || !participant) throw new NotFoundException('Conversation not found');
      const pinned = Array.isArray(conv.pinned_messages) ? conv.pinned_messages : [];
      let updated = pinned;
      if (pin) {
        const message = await manager.getRepository(Message).findOne({
          where: { id: messageId, conversation_id: conversationId, is_deleted: false },
        });
        if (!message) throw new NotFoundException('Message not found');
        if (!pinned.some(p => p.message_id === messageId))
          updated = [...pinned, { message_id: messageId, pinned_by: userId, pinned_at: new Date() }];
      } else updated = pinned.filter(p => p.message_id !== messageId);
      await conversations.update(conversationId, { pinned_messages: updated });
      return { pinned: pin, count: updated.length };
    });
  }

  async getPinnedMessages(
    conversationId: string,
    userId?: string,
  ): Promise<any[]> {
    if (userId) await this.assertParticipant(conversationId, userId);
    const conv = await this.conversationRepo.findOne({
      where: { id: conversationId },
    });
    if (!conv) throw new NotFoundException('Conversation not found');
    return (conv as any).pinned_messages || [];
  }

  // ============================================================
  // Notification Subsystem Extensions
  // ============================================================

  async bulkMarkNotificationsRead(
    userId: string,
    ids: string[],
  ): Promise<{ count: number }> {
    const validIds = Array.isArray(ids)
      ? ids.filter((id) => typeof id === 'string' && id.length > 0)
      : [];
    if (validIds.length === 0) return { count: 0 };
    const result = await this.notificationRepo.update(
      { user_id: userId, id: In(validIds), is_read: false },
      { is_read: true, read_at: new Date() },
    );
    return { count: result.affected || 0 };
  }

  async deleteNotification(
    id: string,
    userId: string,
  ): Promise<{ message: string }> {
    const result = await this.notificationRepo.delete({ id, user_id: userId });
    if (!result.affected) {
      throw new NotFoundException('Notification not found');
    }
    return { message: 'Notification deleted' };
  }

  async getNotificationPreferences(userId: string): Promise<any> {
    const prefs = await this.notificationService.getUserPreferences(userId);
    return {
      user_id: userId,
      preferences: prefs,
    };
  }

  async updateNotificationPreferences(
    userId: string,
    preferences: any,
  ): Promise<any> {
    const updated = await this.notificationService.updateUserPreferences(
      userId,
      preferences,
    );
    return { user_id: userId, preferences: updated, updated_at: new Date() };
  }
}
