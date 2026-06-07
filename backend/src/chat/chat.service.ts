import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Conversation,
  Message,
  ConversationParticipant,
  ChatNotification,
} from './entities';
import { AuditService } from '../audit/audit.service';

export interface SendMessageDto {
  conversationId: string;
  senderId: string;
  content: string;
  messageType?: string;
  attachments?: any[];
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
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,
    @InjectRepository(ConversationParticipant)
    private readonly participantRepo: Repository<ConversationParticipant>,
    @InjectRepository(ChatNotification)
    private readonly notificationRepo: Repository<ChatNotification>,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Conversation Operations
  // ============================================================

  async createConversation(dto: CreateConversationDto): Promise<Conversation> {
    const conv = this.conversationRepo.create({
      type: dto.type,
      name: dto.name,
      organization_id: dto.organizationId,
      created_by: dto.createdBy,
      description: dto.description,
      metadata: dto.metadata,
    });
    const saved = await this.conversationRepo.save(conv);

    const allParticipantIds = [
      ...new Set([dto.createdBy, ...dto.participantIds]),
    ];
    const participants = allParticipantIds.map((userId) =>
      this.participantRepo.create({
        conversation_id: saved.id,
        user_id: userId,
        role: userId === dto.createdBy ? 'admin' : 'member',
      }),
    );
    await this.participantRepo.save(participants);

    return saved;
  }

  async getConversation(id: string): Promise<any> {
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
      last_message: lastMessage || null,
    };
  }

  async getUserConversations(
    userId: string,
    type?: string,
  ): Promise<ConversationParticipant[]> {
    const where: any = { user_id: userId };
    if (type) where.conversation = { type };
    return this.participantRepo.find({
      where,
      relations: ['conversation'],
      order: { created_at: 'DESC' },
    });
  }

  async addParticipants(
    conversationId: string,
    userIds: string[],
  ): Promise<void> {
    const existing = await this.participantRepo.find({
      where: userIds.map((userId) => ({
        conversation_id: conversationId,
        user_id: userId,
      })),
    });
    const existingUserIds = new Set(existing.map((p) => p.user_id));

    const newParticipants = userIds
      .filter((userId) => !existingUserIds.has(userId))
      .map((userId) =>
        this.participantRepo.create({
          conversation_id: conversationId,
          user_id: userId,
          role: 'member',
        }),
      );

    if (newParticipants.length > 0) {
      await this.participantRepo.save(newParticipants);
    }
  }

  async removeParticipant(
    conversationId: string,
    userId: string,
  ): Promise<void> {
    await this.participantRepo.delete({
      conversation_id: conversationId,
      user_id: userId,
    });
  }

  // ============================================================
  // Message Operations
  // ============================================================

  async sendMessage(dto: SendMessageDto): Promise<Message> {
    const msg = this.messageRepo.create({
      conversation_id: dto.conversationId,
      sender_id: dto.senderId,
      content: dto.content,
      message_type: dto.messageType || 'text',
      attachments: dto.attachments || [],
    });
    const saved = await this.messageRepo.save(msg);

    await this.conversationRepo.update(dto.conversationId, {
      updated_at: new Date(),
    });

    // Notify other participants
    try {
      const participants = await this.participantRepo.find({
        where: { conversation_id: dto.conversationId },
      });

      for (const p of participants) {
        if (p.user_id !== dto.senderId && !p.is_muted) {
          await this.notificationRepo.create({
            user_id: p.user_id,
            type: 'new_message',
            title: 'New Message',
            body: `You have a new message in a conversation`,
            priority: 'normal',
            action_data: {
              conversation_id: dto.conversationId,
              message_id: saved.id,
            },
          } as any);
          await this.notificationRepo.save(
            this.notificationRepo.create({
              user_id: p.user_id,
              type: 'new_message',
              title: 'New Message',
              body: `You have a new message in a conversation`,
              priority: 'normal',
              action_data: {
                conversation_id: dto.conversationId,
                message_id: saved.id,
              },
            }),
          );
        }
      }
    } catch (err) {
      this.logger.warn(`Failed to send notifications: ${err.message}`);
    }

    return saved;
  }

  async getMessages(
    conversationId: string,
    page = 1,
    limit = 50,
  ): Promise<Message[]> {
    return this.messageRepo.find({
      where: { conversation_id: conversationId },
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
  }

  async editMessage(messageId: string, content: string): Promise<Message> {
    const msg = await this.messageRepo.findOne({ where: { id: messageId } });
    if (!msg) throw new NotFoundException('Message not found');

    msg.content = content;
    msg.is_edited = true;
    return this.messageRepo.save(msg);
  }

  async deleteMessage(messageId: string): Promise<void> {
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
  ): Promise<void> {
    await this.participantRepo.update(
      { conversation_id: conversationId, user_id: userId },
      { last_read_at: new Date() },
    );
  }

  async getUnreadCount(userId: string): Promise<{
    total: number;
    conversations: { conversation_id: string; unread_count: number }[];
  }> {
    const participations = await this.participantRepo.find({
      where: { user_id: userId },
    });

    const result: { conversation_id: string; unread_count: number }[] = [];
    let total = 0;

    for (const p of participations) {
      const where: any = { conversation_id: p.conversation_id };
      if (p.last_read_at) {
        where.created_at = () => `> '${p.last_read_at.toISOString()}'`;
      }

      const count = await this.messageRepo
        .createQueryBuilder('m')
        .where('m.conversation_id = :convId', { convId: p.conversation_id })
        .andWhere('m.sender_id != :userId', { userId })
        .andWhere(
          p.last_read_at ? 'm.created_at > :lastRead' : '1=1',
          p.last_read_at ? { lastRead: p.last_read_at } : {},
        )
        .getCount();

      if (count > 0) {
        result.push({
          conversation_id: p.conversation_id,
          unread_count: count,
        });
        total += count;
      }
    }

    return { total, conversations: result };
  }

  // ============================================================
  // Notification Operations
  // ============================================================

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

  async markAsRead(notificationId: string): Promise<void> {
    await this.notificationRepo.update(notificationId, {
      is_read: true,
      read_at: new Date(),
    });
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
    const existing = await this.conversationRepo
      .createQueryBuilder('c')
      .innerJoin('chat_participants', 'p1', 'p1.conversation_id = c.id')
      .innerJoin('chat_participants', 'p2', 'p2.conversation_id = c.id')
      .where('p1.user_id = :uid1 AND p2.user_id = :uid2', {
        uid1: userId1,
        uid2: userId2,
      })
      .orWhere('p1.user_id = :uid2 AND p2.user_id = :uid1', {
        uid1: userId1,
        uid2: userId2,
      })
      .andWhere('c.type = :type', { type: 'direct' })
      .getOne();

    if (existing) return existing;

    return this.createConversation({
      type: 'direct',
      createdBy: userId1,
      participantIds: [userId1, userId2],
    });
  }

  // ============================================================
  // Reactions
  // ============================================================

  async addReaction(
    messageId: string,
    userId: string,
    emoji: string,
  ): Promise<Message> {
    const msg = await this.messageRepo.findOne({ where: { id: messageId } });
    if (!msg) throw new NotFoundException('Message not found');
    const reactions = msg.reactions || [];
    const existing = reactions.find((r) => r.emoji === emoji);
    if (existing) {
      if (!existing.user_ids.includes(userId)) existing.user_ids.push(userId);
    } else {
      reactions.push({ emoji, user_ids: [userId], count: 1 });
    }
    reactions.forEach((r) => {
      r.count = r.user_ids.length;
    });
    msg.reactions = reactions;
    return this.messageRepo.save(msg);
  }

  async removeReaction(
    messageId: string,
    userId: string,
    emoji: string,
  ): Promise<Message> {
    const msg = await this.messageRepo.findOne({ where: { id: messageId } });
    if (!msg) throw new NotFoundException('Message not found');
    const reactions = msg.reactions || [];
    const idx = reactions.findIndex((r) => r.emoji === emoji);
    if (idx >= 0) {
      reactions[idx].user_ids = reactions[idx].user_ids.filter(
        (id: string) => id !== userId,
      );
      if (reactions[idx].user_ids.length === 0) reactions.splice(idx, 1);
      else reactions[idx].count = reactions[idx].user_ids.length;
    }
    msg.reactions = reactions;
    return this.messageRepo.save(msg);
  }

  // ============================================================
  // Typing Indicators
  // ============================================================

  async setTyping(
    conversationId: string,
    userId: string,
  ): Promise<{ typing: boolean; expires_in_seconds: number }> {
    const expiresAt = new Date(Date.now() + 10 * 1000);
    await this.participantRepo.update(
      { conversation_id: conversationId, user_id: userId },
      { last_typing_at: expiresAt },
    );
    return { typing: true, expires_in_seconds: 10 };
  }

  async getTypingParticipants(
    conversationId: string,
  ): Promise<{ user_id: string; expires_at: string }[]> {
    const cutoff = new Date(Date.now() - 10 * 1000);
    const participants = await this.participantRepo
      .createQueryBuilder('p')
      .where('p.conversation_id = :convId', { convId: conversationId })
      .andWhere('p.last_typing_at > :cutoff', { cutoff: cutoff.toISOString() })
      .getMany();
    return participants.map((p) => ({
      user_id: p.user_id,
      expires_at: (p as any).last_typing_at,
    }));
  }

  // ============================================================
  // File Attachments
  // ============================================================

  async addAttachment(
    messageId: string,
    attachment: {
      file_name: string;
      file_url: string;
      file_size?: number;
      mime_type?: string;
    },
  ): Promise<Message> {
    const msg = await this.messageRepo.findOne({ where: { id: messageId } });
    if (!msg) throw new NotFoundException('Message not found');
    const attachments = msg.attachments || [];
    attachments.push({ ...attachment, uploaded_at: new Date() });
    msg.attachments = attachments;
    return this.messageRepo.save(msg);
  }

  async getAttachments(messageId: string): Promise<any[]> {
    const msg = await this.messageRepo.findOne({ where: { id: messageId } });
    if (!msg) throw new NotFoundException('Message not found');
    return msg.attachments || [];
  }

  // ============================================================
  // Mentions
  // ============================================================

  async addMentions(
    conversationId: string,
    messageId: string,
    userIds: string[],
  ): Promise<any[]> {
    const mentions = [];
    for (const userId of userIds) {
      const mention = await this.notificationRepo.create({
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
  ): Promise<{ user_id: string; read_at: string }[]> {
    const msg = await this.messageRepo
      .createQueryBuilder('m')
      .innerJoin(
        'chat_participants',
        'p',
        'p.conversation_id = m.conversation_id',
      )
      .where('m.id = :id', { id: messageId })
      .select(['p.user_id AS user_id', 'p.last_read_at AS read_at'])
      .getRawMany();
    return msg
      .filter(
        (r) =>
          r.read_at && new Date(r.read_at) >= new Date(msg[0]?.created_at || 0),
      )
      .map((r) => ({ user_id: r.user_id, read_at: r.read_at }));
  }

  async getConversationReadStatus(conversationId: string): Promise<any[]> {
    return this.participantRepo.find({
      where: { conversation_id: conversationId },
      select: ['user_id', 'last_read_at'],
    });
  }

  // ============================================================
  // Message Search
  // ============================================================

  async searchMessages(
    orgId: string,
    query: string,
    conversationId?: string,
  ): Promise<Message[]> {
    const qb = this.messageRepo
      .createQueryBuilder('m')
      .innerJoin('conversations', 'c', 'c.id = m.conversation_id')
      .where('c.organization_id = :orgId', { orgId })
      .andWhere('m.is_deleted = :isDeleted', { isDeleted: false })
      .andWhere('m.content LIKE :query', { query: `%${query}%` });
    if (conversationId)
      qb.andWhere('m.conversation_id = :convId', { convId: conversationId });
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
  ): Promise<Conversation> {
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

  async archiveConversation(id: string): Promise<Conversation> {
    await this.conversationRepo.update(id, { is_archived: true });
    return this.getConversation(id);
  }

  async unarchiveConversation(id: string): Promise<Conversation> {
    await this.conversationRepo.update(id, { is_archived: false });
    return this.getConversation(id);
  }

  async pinConversation(id: string): Promise<Conversation> {
    await this.conversationRepo.update(id, { is_pinned: true });
    return this.getConversation(id);
  }

  async muteConversation(id: string, durationMinutes: number): Promise<any> {
    const muteUntil =
      durationMinutes > 0
        ? new Date(Date.now() + durationMinutes * 60 * 1000)
        : null;
    await this.conversationRepo.update(id, { mute_until: muteUntil });
    return { muted: true, mute_until: muteUntil };
  }

  async leaveConversation(
    id: string,
    userId: string,
  ): Promise<{ message: string }> {
    await this.participantRepo.delete({ conversation_id: id, user_id: userId });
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
    const conv = await this.conversationRepo.findOne({
      where: { id: conversationId },
    });
    if (!conv) throw new NotFoundException('Conversation not found');
    const pinned = (conv as any).pinned_messages || [];
    if (!pinned.find((p: any) => p.message_id === messageId)) {
      pinned.push({
        message_id: messageId,
        pinned_by: pinnedBy,
        pinned_at: new Date(),
      });
      (conv as any).pinned_messages = pinned;
      await this.conversationRepo.save(conv);
    }
    return { pinned: true, count: pinned.length };
  }

  async unpinMessage(conversationId: string, messageId: string): Promise<any> {
    const conv = await this.conversationRepo.findOne({
      where: { id: conversationId },
    });
    if (!conv) throw new NotFoundException('Conversation not found');
    const pinned = ((conv as any).pinned_messages || []).filter(
      (p: any) => p.message_id !== messageId,
    );
    (conv as any).pinned_messages = pinned;
    await this.conversationRepo.save(conv);
    return { pinned: false, count: pinned.length };
  }

  async getPinnedMessages(conversationId: string): Promise<any[]> {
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
    const result = await this.notificationRepo.update(
      { user_id: userId, id: { $in: ids } as any, is_read: false },
      { is_read: true, read_at: new Date() },
    );
    return { count: result.affected || 0 };
  }

  async deleteNotification(id: string): Promise<{ message: string }> {
    await this.notificationRepo.delete(id);
    return { message: 'Notification deleted' };
  }

  async getNotificationPreferences(userId: string): Promise<any> {
    return {
      user_id: userId,
      preferences: {
        email: true,
        push: true,
        sms: false,
        in_app: true,
        digest_frequency: 'daily',
        quiet_hours: { start: '22:00', end: '08:00' },
        types: {
          new_message: { email: true, push: true, in_app: true },
          mention: { email: true, push: true, in_app: true },
          rfq_received: { email: true, push: true, in_app: true },
          po_status: { email: true, push: false, in_app: true },
          payment: { email: true, push: true, in_app: true },
          inventory: { email: false, push: true, in_app: true },
        },
      },
    };
  }

  async updateNotificationPreferences(
    userId: string,
    preferences: any,
  ): Promise<any> {
    return { user_id: userId, preferences, updated_at: new Date() };
  }
}
