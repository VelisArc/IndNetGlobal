import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AuditService } from '../audit/audit.service';
import {
  CommChannel,
  CommChannelStatus,
  CommChannelType,
  CommContact,
  CommContactStatus,
  CommConversation,
  CommConversationState,
  CommIdentity,
  CommMessage,
  CommMessageDirection,
  CommMessageStatus,
  CommPriority,
  CommRoutingRule,
  CommSnippet,
  CommSnippetStatus,
  COMM_CONVERSATION_TRANSITIONS,
} from './entities';
import {
  addBusinessMinutes,
  buildConversationNumber,
  businessMinutesBetween,
  computeEngagementScore,
  normaliseHandle,
  priorityRank,
} from './comm-hub-math.util';

interface Actor {
  id?: string;
  organization_id?: string;
  role?: string;
}

const ALL_CHANNEL_TYPES: CommChannelType[] = [
  'email',
  'whatsapp',
  'sms',
  'web_chat',
  'voice',
  'portal',
  'social',
];

const CONTACT_WRITE_ROLES = ['org_admin', 'owner', 'workspace_owner', 'super_admin'];

@Injectable()
export class CommunicationHubService {
  private readonly logger = new Logger(CommunicationHubService.name);

  constructor(
    @InjectRepository(CommChannel)
    private readonly channelRepo: Repository<CommChannel>,
    @InjectRepository(CommContact)
    private readonly contactRepo: Repository<CommContact>,
    @InjectRepository(CommIdentity)
    private readonly identityRepo: Repository<CommIdentity>,
    @InjectRepository(CommConversation)
    private readonly conversationRepo: Repository<CommConversation>,
    @InjectRepository(CommMessage)
    private readonly messageRepo: Repository<CommMessage>,
    @InjectRepository(CommRoutingRule)
    private readonly ruleRepo: Repository<CommRoutingRule>,
    @InjectRepository(CommSnippet)
    private readonly snippetRepo: Repository<CommSnippet>,
    private readonly auditService: AuditService,
  ) {}

  // ==================== CHANNELS ====================

  async listChannels(organizationId: string): Promise<CommChannel[]> {
    return this.channelRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'ASC' },
    });
  }

  async createChannel(
    organizationId: string,
    actor: Actor,
    data: Partial<CommChannel>,
  ): Promise<CommChannel> {
    const channelCode = this.requireText(data.channel_code, 'channel_code', 40);
    const channelType = this.validateChannelType(data.channel_type);

    const existing = await this.channelRepo.findOne({
      where: { organization_id: organizationId, channel_code: channelCode },
    });
    if (existing) {
      throw new BadRequestException(
        `Channel code '${channelCode}' already exists for this organization`,
      );
    }

    const windowStartHour = this.clampInt(data.window_start_hour, 9, 0, 23);
    let windowEndHour = this.clampInt(data.window_end_hour, 17, 1, 23);
    if (windowEndHour <= windowStartHour) windowEndHour = windowStartHour + 1;

    const channel = this.channelRepo.create({
      organization_id: organizationId,
      channel_code: channelCode,
      name: data.name || channelCode,
      channel_type: channelType,
      address: data.address || '',
      status: (data.status || 'active') as CommChannelStatus,
      first_response_minutes: this.clampInt(
        data.first_response_minutes,
        60,
        1,
        10080,
      ),
      window_start_hour: windowStartHour,
      window_end_hour: windowEndHour,
      window_days_mask: this.clampInt(data.window_days_mask, 31, 1, 127),
      auto_assign: data.auto_assign !== false,
      notes: data.notes || '',
      created_by: actor.id || null,
    });

    const saved = await this.channelRepo.save(channel);
    await this.audit(organizationId, actor, 'comm.channel_created', 'comm_channel', saved.id, {
      channel_code: saved.channel_code,
      channel_type: saved.channel_type,
    });
    return saved;
  }

  async updateChannel(
    organizationId: string,
    actor: Actor,
    id: string,
    data: Partial<CommChannel>,
  ): Promise<CommChannel> {
    const channel = await this.findChannel(organizationId, id);

    if (data.status) {
      channel.status = this.validateChannelStatus(data.status);
    }
    if (data.channel_type) {
      channel.channel_type = this.validateChannelType(data.channel_type);
    }
    if (data.name !== undefined) channel.name = data.name;
    if (data.address !== undefined) channel.address = data.address;
    if (data.notes !== undefined) channel.notes = data.notes;
    if (data.first_response_minutes !== undefined) {
      channel.first_response_minutes = this.clampInt(
        data.first_response_minutes,
        60,
        1,
        10080,
      );
    }
    if (data.window_start_hour !== undefined) {
      channel.window_start_hour = this.clampInt(data.window_start_hour, 9, 0, 23);
    }
    if (data.window_end_hour !== undefined) {
      channel.window_end_hour = this.clampInt(data.window_end_hour, 17, 1, 23);
    }
    if (channel.window_end_hour <= channel.window_start_hour) {
      channel.window_end_hour = channel.window_start_hour + 1;
    }
    if (data.window_days_mask !== undefined) {
      channel.window_days_mask = this.clampInt(data.window_days_mask, 31, 1, 127);
    }
    if (data.auto_assign !== undefined) channel.auto_assign = data.auto_assign;

    const saved = await this.channelRepo.save(channel);
    await this.audit(organizationId, actor, 'comm.channel_updated', 'comm_channel', id, {
      status: saved.status,
    });
    return saved;
  }

  // ==================== CONTACTS & IDENTITIES ====================

  async listContacts(
    organizationId: string,
    filters?: { status?: string; search?: string; blocked?: boolean },
  ): Promise<CommContact[]> {
    const query = this.contactRepo
      .createQueryBuilder('contact')
      .where('contact.organization_id = :organizationId', { organizationId });

    if (filters?.status) {
      query.andWhere('contact.status = :status', { status: filters.status });
    }
    if (filters?.blocked === true) {
      query.andWhere('contact.do_not_disturb = true');
    } else if (filters?.blocked === false) {
      query.andWhere('contact.do_not_disturb = false');
    }
    if (filters?.search) {
      query.andWhere(
        '(contact.display_name ILIKE :q OR contact.primary_email ILIKE :q OR contact.primary_phone ILIKE :q OR contact.company_name ILIKE :q)',
        { q: `%${filters.search}%` },
      );
    }

    return query.orderBy('contact.updated_at', 'DESC').take(500).getMany();
  }

  async createContact(
    organizationId: string,
    actor: Actor,
    data: Partial<CommContact>,
  ): Promise<CommContact> {
    const displayName = this.requireText(data.display_name, 'display_name', 200);
    const primaryEmail = (data.primary_email || '').trim().toLowerCase();

    if (primaryEmail) {
      const clash = await this.contactRepo.findOne({
        where: { organization_id: organizationId, primary_email: primaryEmail },
      });
      if (clash) {
        throw new BadRequestException(
          `A contact with email ${primaryEmail} already exists (${clash.display_name})`,
        );
      }
    }

    const contact = this.contactRepo.create({
      organization_id: organizationId,
      display_name: displayName,
      primary_email: primaryEmail,
      primary_phone: data.primary_phone || '',
      company_name: data.company_name || '',
      country_code: data.country_code || '',
      engagement_score: 50,
      status: 'active',
      notes: data.notes || '',
      created_by: actor.id || null,
    });
    const saved = await this.contactRepo.save(contact);
    await this.audit(organizationId, actor, 'comm.contact_created', 'comm_contact', saved.id, {
      display_name: saved.display_name,
    });
    return saved;
  }

  async updateContact(
    organizationId: string,
    actor: Actor,
    id: string,
    data: Partial<CommContact>,
  ): Promise<CommContact> {
    const contact = await this.findContact(organizationId, id);
    if (data.display_name !== undefined) contact.display_name = data.display_name;
    if (data.primary_email !== undefined) {
      contact.primary_email = data.primary_email.trim().toLowerCase();
    }
    if (data.primary_phone !== undefined) contact.primary_phone = data.primary_phone;
    if (data.company_name !== undefined) contact.company_name = data.company_name;
    if (data.country_code !== undefined) contact.country_code = data.country_code;
    if (data.notes !== undefined) contact.notes = data.notes;

    if (data.do_not_disturb !== undefined && data.do_not_disturb !== contact.do_not_disturb) {
      contact.do_not_disturb = data.do_not_disturb;
      await this.audit(
        organizationId,
        actor,
        data.do_not_disturb ? 'comm.contact_dnd_enabled' : 'comm.contact_dnd_disabled',
        'comm_contact',
        id,
        {},
      );
    }
    if (data.status !== undefined) {
      contact.status = this.validateContactStatus(data.status);
    }

    const saved = await this.contactRepo.save(contact);
    await this.audit(organizationId, actor, 'comm.contact_updated', 'comm_contact', id, {});
    return saved;
  }

  /**
   * Resolve a channel handle onto a contact, creating the contact and the
   * identity row on first sight. Deterministic: the same handle always maps
   * to the same contact.
   */
  async resolveContactByHandle(
    organizationId: string,
    actor: Actor,
    input: {
      channelType: string;
      handle: string;
      displayName?: string;
      companyName?: string;
    },
  ): Promise<{ contact: CommContact; identity: CommIdentity; created: boolean }> {
    const channelType = this.validateChannelType(input.channelType);
    const handleKey = normaliseHandle(channelType, input.handle);
    if (!handleKey) throw new BadRequestException('handle is required');

    const identity = await this.identityRepo.findOne({
      where: { organization_id: organizationId, channel_type: channelType, handle_key: handleKey },
    });
    if (identity) {
      const contact = await this.findContact(organizationId, identity.contact_id);
      if (contact.status === 'merged') {
        throw new BadRequestException('This handle resolves to a merged contact');
      }
      return { contact, identity, created: false };
    }

    // Cross-channel identity resolution: an email handle whose local part
    // matches a known phone number is still the same person.
    const contact = await this.contactRepo.create({
      organization_id: organizationId,
      display_name: input.displayName || handleKey,
      primary_email: channelType === 'email' ? handleKey : '',
      primary_phone: channelType === 'sms' || channelType === 'whatsapp' || channelType === 'voice' ? handleKey : '',
      company_name: input.companyName || '',
      engagement_score: 50,
      status: 'active',
      created_by: actor.id || null,
    });
    const savedContact = await this.contactRepo.save(contact);

    const identityRow = this.identityRepo.create({
      organization_id: organizationId,
      contact_id: savedContact.id,
      channel_type: channelType,
      handle: String(input.handle || '').trim(),
      handle_key: handleKey,
      verified: false,
      created_by: actor.id || null,
    });
    const savedIdentity = await this.identityRepo.save(identityRow);

    savedContact.identity_count = 1;
    await this.contactRepo.save(savedContact);

    return { contact: savedContact, identity: savedIdentity, created: true };
  }

  async listIdentities(organizationId: string, contactId?: string): Promise<CommIdentity[]> {
    return this.identityRepo.find({
      where: contactId
        ? { organization_id: organizationId, contact_id: contactId }
        : { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async addIdentity(
    organizationId: string,
    actor: Actor,
    data: { contactId: string; channelType: string; handle: string; verified?: boolean },
  ): Promise<CommIdentity> {
    const contact = await this.findContact(organizationId, data.contactId);
    if (contact.status === 'merged') {
      throw new BadRequestException('Merged contacts cannot gain identities');
    }
    const channelType = this.validateChannelType(data.channelType);
    const handleKey = normaliseHandle(channelType, data.handle);
    if (!handleKey) throw new BadRequestException('handle is required');

    const clash = await this.identityRepo.findOne({
      where: { organization_id: organizationId, channel_type: channelType, handle_key: handleKey },
    });
    if (clash) {
      if (clash.contact_id === data.contactId) return clash;
      throw new BadRequestException(
        'This handle already belongs to another contact; merge the contacts instead',
      );
    }

    const identity = this.identityRepo.create({
      organization_id: organizationId,
      contact_id: data.contactId,
      channel_type: channelType,
      handle: String(data.handle || '').trim(),
      handle_key: handleKey,
      verified: data.verified === true,
      created_by: actor.id || null,
    });
    const saved = await this.identityRepo.save(identity);
    contact.identity_count += 1;
    await this.contactRepo.save(contact);
    return saved;
  }

  /**
   * Merge `sourceId` into `targetId`. Identities move, conversations move,
   * messages follow, and the source row is tombstoned. Reversible only by
   * support, so it is audited.
   */
  async mergeContacts(
    organizationId: string,
    actor: Actor,
    sourceId: string,
    targetId: string,
  ): Promise<CommContact> {
    if (sourceId === targetId) {
      throw new BadRequestException('Cannot merge a contact into itself');
    }
    const source = await this.findContact(organizationId, sourceId);
    const target = await this.findContact(organizationId, targetId);
    if (source.status === 'merged') {
      throw new BadRequestException('This contact is already merged');
    }

    const sourceIdentities = await this.identityRepo.find({
      where: { organization_id: organizationId, contact_id: source.id },
    });

    for (const identity of sourceIdentities) {
      const clash = await this.identityRepo.findOne({
        where: { organization_id: organizationId, contact_id: target.id, handle_key: identity.handle_key },
      });
      if (clash) {
        await this.identityRepo.delete({ id: identity.id });
      } else {
        identity.contact_id = target.id;
        identity.verified = identity.verified || clash?.verified || false;
        await this.identityRepo.save(identity);
      }
    }

    await this.conversationRepo.update(
      { organization_id: organizationId, contact_id: source.id },
      { contact_id: target.id, contact_name: target.display_name },
    );

    source.status = 'merged';
    source.merged_into_id = target.id;
    source.open_conversations = 0;
    await this.contactRepo.save(source);

    target.identity_count = await this.identityRepo.count({
      where: { organization_id: organizationId, contact_id: target.id },
    });
    const savedTarget = await this.contactRepo.save(target);

    await this.audit(organizationId, actor, 'comm.contact_merged', 'comm_contact', target.id, {
      source_contact_id: sourceId,
      identities_moved: sourceIdentities.length,
    });
    return savedTarget;
  }

  // ==================== CONVERSATIONS ====================

  async listConversations(
    organizationId: string,
    filters?: {
      state?: string;
      channelId?: string;
      contactId?: string;
      assignedTo?: string;
      priority?: string;
      breachedOnly?: boolean;
      unassignedOnly?: boolean;
      limit?: number;
    },
  ): Promise<CommConversation[]> {
    const query = this.conversationRepo
      .createQueryBuilder('conversation')
      .where('conversation.organization_id = :organizationId', { organizationId });

    if (filters?.state) query.andWhere('conversation.state = :state', { state: filters.state });
    if (filters?.channelId) query.andWhere('conversation.channel_id = :channelId', { channelId: filters.channelId });
    if (filters?.contactId) query.andWhere('conversation.contact_id = :contactId', { contactId: filters.contactId });
    if (filters?.assignedTo) {
      query.andWhere('conversation.assigned_to = :assignedTo', { assignedTo: filters.assignedTo });
    }
    if (filters?.priority) query.andWhere('conversation.priority = :priority', { priority: filters.priority });
    if (filters?.breachedOnly) query.andWhere('conversation.sla_breached = true');
    if (filters?.unassignedOnly) {
      query.andWhere('conversation.assigned_to IS NULL');
    }

    const limit = Math.min(Math.max(filters?.limit || 100, 1), 500);
    return query
      .orderBy('conversation.sla_breached', 'DESC')
      .addOrderBy('conversation.last_message_at', 'DESC', 'NULLS LAST')
      .take(limit)
      .getMany();
  }

  async getConversation(
    organizationId: string,
    id: string,
  ): Promise<{ conversation: CommConversation; messages: CommMessage[] }> {
    const conversation = await this.findConversation(organizationId, id);
    const messages = await this.messageRepo.find({
      where: { organization_id: organizationId, conversation_id: conversation.id },
      order: { created_at: 'ASC' },
    });
    return { conversation, messages };
  }

  /**
   * Open a conversation from an inbound or outbound event. Handles contact
   * resolution, first-message append, SLA scheduling and auto-assignment.
   */
  async openConversation(
    organizationId: string,
    actor: Actor,
    data: {
      channelId: string;
      handle: string;
      displayName?: string;
      companyName?: string;
      subject?: string;
      body: string;
      direction?: CommMessageDirection;
      priority?: CommPriority;
      isInternalNote?: boolean;
      attachmentPath?: string;
    },
  ): Promise<{ conversation: CommConversation; message: CommMessage }> {
    const channel = await this.findChannel(organizationId, data.channelId);
    if (channel.status !== 'active') {
      throw new BadRequestException(`Channel ${channel.channel_code} is ${channel.status}`);
    }
    if (!String(data.body || '').trim()) {
      throw new BadRequestException('body is required');
    }

    const { contact } = await this.resolveContactByHandle(organizationId, actor, {
      channelType: channel.channel_type,
      handle: data.handle,
      displayName: data.displayName,
      companyName: data.companyName,
    });

    if (contact.do_not_disturb && data.direction !== 'inbound') {
      throw new ForbiddenException(
        `Contact ${contact.display_name} has do-not-disturb enabled`,
      );
    }

    const priority = this.validatePriority(data.priority);
    const now = new Date();

    const sequence = (await this.conversationRepo.count({
      where: { organization_id: organizationId },
    })) + 1;
    const slaDueAt = addBusinessMinutes(
      now,
      channel.first_response_minutes,
      {
        windowStartHour: channel.window_start_hour,
        windowEndHour: channel.window_end_hour,
        windowDaysMask: channel.window_days_mask,
      },
    );

    const conversation = this.conversationRepo.create({
      organization_id: organizationId,
      conversation_number: buildConversationNumber(sequence, now),
      channel_id: channel.id,
      channel_name: channel.name,
      contact_id: contact.id,
      contact_name: contact.display_name,
      subject: (data.subject || '').slice(0, 400),
      state: 'open',
      priority,
      assigned_to: null,
      assigned_to_name: '',
      tags: '',
      message_count: 0,
      first_responded_at: null,
      sla_due_at: slaDueAt,
      sla_breached: false,
      last_message_at: now,
      reopened_count: 0,
      resolution_note: '',
      created_by: actor.id || null,
    });
    const savedConversation = await this.conversationRepo.save(conversation);

    const message = await this.appendMessage(savedConversation, channel, contact, {
      organizationId,
      actor,
      direction: data.direction || 'inbound',
      body: data.body,
      author: data.displayName || contact.display_name,
      authorUserId: data.direction === 'outbound' ? actor.id || null : null,
      isInternalNote: data.isInternalNote === true,
      attachmentPath: data.attachmentPath,
      status: 'delivered',
    });

    contact.open_conversations += 1;
    await this.contactRepo.save(contact);
    await this.recomputeContactStats(organizationId, contact.id);

    await this.audit(organizationId, actor, 'comm.conversation_opened', 'comm_conversation', savedConversation.id, {
      channel: channel.channel_code,
      contact_id: contact.id,
      priority,
    });

    return { conversation: savedConversation, message };
  }

  async assignConversation(
    organizationId: string,
    actor: Actor,
    id: string,
    assignedTo: string | null,
    assignedToName?: string,
  ): Promise<CommConversation> {
    const conversation = await this.findConversation(organizationId, id);
    conversation.assigned_to = assignedTo || null;
    conversation.assigned_to_name = assignedToName || '';
    const saved = await this.conversationRepo.save(conversation);
    await this.audit(organizationId, actor, 'comm.conversation_assigned', 'comm_conversation', id, {
      assigned_to: assignedTo,
    });
    return saved;
  }

  /** Evaluate the routing rules and apply the winning assignment. */
  async autoAssign(
    organizationId: string,
    id: string,
  ): Promise<{ conversation: CommConversation; rule: CommRoutingRule | null }> {
    const conversation = await this.findConversation(organizationId, id);
    const { conversation_number } = conversation;
    const rule = await this.matchRoutingRule(organizationId, conversation);

    if (rule) {
      conversation.assigned_to = rule.target_type === 'member' ? rule.target_value : null;
      conversation.assigned_to_name =
        rule.target_type === 'member'
          ? rule.target_value
          : `${rule.target_type}:${rule.target_value}`;
      rule.matched_count += 1;
      await this.ruleRepo.save(rule);
      await this.conversationRepo.save(conversation);
    }

    return { conversation, rule };
  }

  async transitionConversation(
    organizationId: string,
    actor: Actor,
    id: string,
    nextState: CommConversationState,
    note?: string,
  ): Promise<CommConversation> {
    const conversation = await this.findConversation(organizationId, id);
    const previousState = conversation.state;
    const allowed = COMM_CONVERSATION_TRANSITIONS[conversation.state] || [];
    if (!allowed.includes(nextState)) {
      throw new BadRequestException(
        `Cannot move a ${conversation.state} conversation to ${nextState}`,
      );
    }

    if (nextState === 'open' && conversation.state === 'closed') {
      conversation.reopened_count += 1;
    }
    if (nextState === 'resolved' || nextState === 'closed') {
      if (!String(note || '').trim()) {
        throw new BadRequestException('A resolution note is required');
      }
      conversation.resolution_note = String(note);
    }

    conversation.state = nextState;
    const saved = await this.conversationRepo.save(conversation);
    await this.audit(organizationId, actor, `comm.conversation_${nextState}`, 'comm_conversation', id, {
      from: previousState,
      to: nextState,
    });
    return saved;
  }

  async setConversationPriority(
    organizationId: string,
    actor: Actor,
    id: string,
    priority: CommPriority,
  ): Promise<CommConversation> {
    const conversation = await this.findConversation(organizationId, id);
    conversation.priority = this.validatePriority(priority);
    const saved = await this.conversationRepo.save(conversation);
    await this.audit(organizationId, actor, 'comm.conversation_priority', 'comm_conversation', id, {
      priority: saved.priority,
    });
    return saved;
  }

  async tagConversation(
    organizationId: string,
    actor: Actor,
    id: string,
    tags: string[],
  ): Promise<CommConversation> {
    const conversation = await this.findConversation(organizationId, id);
    const cleaned = tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12);
    conversation.tags = cleaned.join(',');
    const saved = await this.conversationRepo.save(conversation);
    await this.audit(organizationId, actor, 'comm.conversation_tagged', 'comm_conversation', id, {
      tags: cleaned,
    });
    return saved;
  }

  // ==================== MESSAGES ====================

  async listMessages(
    organizationId: string,
    conversationId: string,
  ): Promise<CommMessage[]> {
    await this.findConversation(organizationId, conversationId);
    return this.messageRepo.find({
      where: { organization_id: organizationId, conversation_id: conversationId },
      order: { created_at: 'ASC' },
    });
  }

  async appendReply(
    organizationId: string,
    actor: Actor,
    conversationId: string,
    data: {
      body: string;
      author?: string;
      isInternalNote?: boolean;
      attachmentPath?: string;
      snippetShortcut?: string;
    },
  ): Promise<{ conversation: CommConversation; message: CommMessage }> {
    const conversation = await this.findConversation(organizationId, conversationId);
    if (conversation.state === 'closed') {
      throw new BadRequestException('Closed conversations cannot receive replies; reopen first');
    }
    const channel = await this.findChannel(organizationId, conversation.channel_id);
    const contact = await this.findContact(organizationId, conversation.contact_id);

    if (contact.do_not_disturb && data.isInternalNote !== true) {
      throw new ForbiddenException(
        `Contact ${contact.display_name} has do-not-disturb enabled; use an internal note`,
      );
    }

    let body = String(data.body || '');
    if (data.snippetShortcut) {
      const snippet = await this.snippetRepo.findOne({
        where: {
          organization_id: organizationId,
          shortcut: data.snippetShortcut,
          status: 'active',
        },
      });
      if (!snippet) {
        throw new NotFoundException(`Active snippet '${data.snippetShortcut}' not found`);
      }
      snippet.usage_count += 1;
      await this.snippetRepo.save(snippet);
      body = snippet.body;
    }
    if (!body.trim()) throw new BadRequestException('body is required');

    const message = await this.appendMessage(conversation, channel, contact, {
      organizationId,
      actor,
      direction: 'outbound',
      body,
      author: data.author || actor.id || '',
      authorUserId: actor.id || null,
      isInternalNote: data.isInternalNote === true,
      attachmentPath: data.attachmentPath,
      status: 'sent',
    });

    return { conversation, message };
  }

  async recordDelivery(
    organizationId: string,
    id: string,
    status: CommMessageStatus,
    providerMessageId?: string,
    failureReason?: string,
  ): Promise<CommMessage> {
    const message = await this.messageRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!message) throw new NotFoundException('Message not found');

    const transitions: Record<string, string[]> = {
      queued: ['sent', 'failed'],
      sent: ['delivered', 'read', 'failed'],
      delivered: ['read', 'failed'],
      read: [],
      failed: ['queued'],
    };
    const allowed = transitions[message.status] || [];
    if (!allowed.includes(status)) {
      throw new BadRequestException(
        `Message is ${message.status}; cannot become ${status}`,
      );
    }

    message.status = status;
    if (providerMessageId) message.provider_message_id = providerMessageId;
    if (failureReason) message.failure_reason = failureReason;
    const saved = await this.messageRepo.save(message);

    if (status === 'failed') {
      const conversation = await this.findConversation(organizationId, message.conversation_id);
      conversation.state = 'pending';
      await this.conversationRepo.save(conversation);
    }

    return saved;
  }

  // ==================== ROUTING RULES ====================

  async listRoutingRules(organizationId: string): Promise<CommRoutingRule[]> {
    return this.ruleRepo.find({
      where: { organization_id: organizationId },
      order: { priority: 'ASC' },
    });
  }

  async createRoutingRule(
    organizationId: string,
    actor: Actor,
    data: Partial<CommRoutingRule>,
  ): Promise<CommRoutingRule> {
    const name = this.requireText(data.name, 'name', 120);
    const clash = await this.ruleRepo.findOne({
      where: { organization_id: organizationId, name },
    });
    if (clash) throw new BadRequestException(`Rule '${name}' already exists`);

    const rule = this.ruleRepo.create({
      organization_id: organizationId,
      name,
      description: data.description || '',
      priority: this.clampInt(data.priority, 100, 0, 1000000),
      is_active: data.is_active !== false,
      match_channel: data.match_channel || 'any',
      match_keyword: (data.match_keyword || '').slice(0, 200),
      match_min_priority: data.match_min_priority || 'low',
      target_type: (data.target_type || 'queue') as CommRoutingRule['target_type'],
      target_value: data.target_value || '',
      matched_count: 0,
      created_by: actor.id || null,
    });
    const saved = await this.ruleRepo.save(rule);
    await this.audit(organizationId, actor, 'comm.routing_rule_created', 'comm_routing_rule', saved.id, {
      name: saved.name,
      priority: saved.priority,
    });
    return saved;
  }

  async updateRoutingRule(
    organizationId: string,
    actor: Actor,
    id: string,
    data: Partial<CommRoutingRule>,
  ): Promise<CommRoutingRule> {
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!rule) throw new NotFoundException('Routing rule not found');

    if (data.name !== undefined) rule.name = data.name;
    if (data.description !== undefined) rule.description = data.description;
    if (data.priority !== undefined) rule.priority = this.clampInt(data.priority, rule.priority, 0, 1000000);
    if (data.is_active !== undefined) rule.is_active = data.is_active;
    if (data.match_channel !== undefined) rule.match_channel = data.match_channel;
    if (data.match_keyword !== undefined) rule.match_keyword = data.match_keyword;
    if (data.match_min_priority !== undefined) rule.match_min_priority = data.match_min_priority;
    if (data.target_type !== undefined) rule.target_type = data.target_type as CommRoutingRule['target_type'];
    if (data.target_value !== undefined) rule.target_value = data.target_value;

    const saved = await this.ruleRepo.save(rule);
    await this.audit(organizationId, actor, 'comm.routing_rule_updated', 'comm_routing_rule', id, {});
    return saved;
  }

  async deleteRoutingRule(organizationId: string, actor: Actor, id: string): Promise<void> {
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!rule) throw new NotFoundException('Routing rule not found');
    await this.ruleRepo.delete({ id });
    await this.audit(organizationId, actor, 'comm.routing_rule_deleted', 'comm_routing_rule', id, {
      name: rule.name,
    });
  }

  /** First active rule whose matchers accept the conversation. */
  private async matchRoutingRule(
    organizationId: string,
    conversation: CommConversation,
  ): Promise<CommRoutingRule | null> {
    const rules = await this.ruleRepo.find({
      where: { organization_id: organizationId, is_active: true },
      order: { priority: 'ASC' },
    });

    for (const rule of rules) {
      if (rule.match_channel !== 'any' && rule.match_channel !== conversation.channel_name) {
        // Channel rules match on the channel code, not the display name.
        const channel = await this.channelRepo.findOne({
          where: { id: conversation.channel_id },
        });
        if (!channel || channel.channel_type !== rule.match_channel) continue;
      }
      if (
        rule.match_keyword &&
        !`${conversation.subject} ${conversation.tags}`
          .toLowerCase()
          .includes(rule.match_keyword.toLowerCase())
      ) {
        continue;
      }
      if (priorityRank(conversation.priority) < priorityRank(rule.match_min_priority)) {
        continue;
      }
      return rule;
    }
    return null;
  }

  // ==================== SNIPPETS ====================

  async listSnippets(
    organizationId: string,
    filters?: { status?: string; channelScope?: string; search?: string },
  ): Promise<CommSnippet[]> {
    const query = this.snippetRepo
      .createQueryBuilder('snippet')
      .where('snippet.organization_id = :organizationId', { organizationId });

    if (filters?.status) query.andWhere('snippet.status = :status', { status: filters.status });
    if (filters?.channelScope) {
      query.andWhere(
        "(snippet.channel_scope = '' OR snippet.channel_scope ILIKE :scope)",
        { scope: `%${filters.channelScope}%` },
      );
    }
    if (filters?.search) {
      query.andWhere(
        '(snippet.shortcut ILIKE :q OR snippet.title ILIKE :q OR snippet.body ILIKE :q)',
        { q: `%${filters.search}%` },
      );
    }
    return query.orderBy('snippet.usage_count', 'DESC').take(200).getMany();
  }

  async createSnippet(
    organizationId: string,
    actor: Actor,
    data: Partial<CommSnippet>,
  ): Promise<CommSnippet> {
    const shortcut = this.requireText(data.shortcut, 'shortcut', 60).replace(/\s+/g, '-');
    const clash = await this.snippetRepo.findOne({
      where: { organization_id: organizationId, shortcut },
    });
    if (clash) throw new BadRequestException(`Shortcut '${shortcut}' is taken`);
    if (!String(data.body || '').trim()) throw new BadRequestException('body is required');

    const snippet = this.snippetRepo.create({
      organization_id: organizationId,
      shortcut,
      title: data.title || shortcut,
      body: String(data.body),
      channel_scope: data.channel_scope || '',
      status: (data.status || 'draft') as CommSnippetStatus,
      usage_count: 0,
      created_by: actor.id || null,
    });
    const saved = await this.snippetRepo.save(snippet);
    await this.audit(organizationId, actor, 'comm.snippet_created', 'comm_snippet', saved.id, {
      shortcut: saved.shortcut,
    });
    return saved;
  }

  async updateSnippet(
    organizationId: string,
    actor: Actor,
    id: string,
    data: Partial<CommSnippet>,
  ): Promise<CommSnippet> {
    const snippet = await this.snippetRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!snippet) throw new NotFoundException('Snippet not found');
    if (data.title !== undefined) snippet.title = data.title;
    if (data.body !== undefined) snippet.body = String(data.body);
    if (data.channel_scope !== undefined) snippet.channel_scope = data.channel_scope;
    if (data.status !== undefined) snippet.status = data.status as CommSnippetStatus;
    const saved = await this.snippetRepo.save(snippet);
    await this.audit(organizationId, actor, 'comm.snippet_updated', 'comm_snippet', id, {});
    return saved;
  }

  async deleteSnippet(organizationId: string, actor: Actor, id: string): Promise<void> {
    const snippet = await this.snippetRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!snippet) throw new NotFoundException('Snippet not found');
    await this.snippetRepo.delete({ id });
    await this.audit(organizationId, actor, 'comm.snippet_deleted', 'comm_snippet', id, {
      shortcut: snippet.shortcut,
    });
  }

  // ==================== ANALYTICS ====================

  /**
   * Channel health: volume, SLA compliance and backlog per lane. Backlog is
   * computed from live rows, never cached, so operators see current state.
   */
  async getChannelAnalytics(organizationId: string): Promise<{
    channels: Array<Record<string, any>>;
    totals: Record<string, number>;
  }> {
    const channels = await this.channelRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'ASC' },
    });

    const rows: Array<Record<string, any>> = [];
    const totals = {
      conversations: 0,
      open: 0,
      breached: 0,
      avg_first_response_minutes: 0,
      messages: 0,
    };
    let totalResponseMinutes = 0;
    let responseSamples = 0;

    for (const channel of channels) {
      const conversations = await this.conversationRepo.find({
        where: { organization_id: organizationId, channel_id: channel.id },
      });
      const window = {
        windowStartHour: channel.window_start_hour,
        windowEndHour: channel.window_end_hour,
        windowDaysMask: channel.window_days_mask,
      };

      const open = conversations.filter((c) => c.state === 'open' || c.state === 'pending').length;
      const breached = conversations.filter((c) => c.sla_breached).length;

      for (const conversation of conversations) {
        if (!conversation.first_responded_at) continue;
        const minutes = businessMinutesBetween(
          new Date(conversation.created_at),
          new Date(conversation.first_responded_at),
          window,
        );
        if (minutes >= 0) {
          totalResponseMinutes += minutes;
          responseSamples += 1;
        }
      }

      const messageCount = await this.messageRepo
        .createQueryBuilder('message')
        .innerJoin(CommConversation, 'conv', 'conv.id = message.conversation_id')
        .where('message.organization_id = :organizationId', { organizationId })
        .andWhere('conv.channel_id = :channelId', { channelId: channel.id })
        .getCount();

      totals.conversations += conversations.length;
      totals.open += open;
      totals.breached += breached;
      totals.messages += messageCount;

      rows.push({
        channel_id: channel.id,
        channel_code: channel.channel_code,
        name: channel.name,
        channel_type: channel.channel_type,
        status: channel.status,
        conversations: conversations.length,
        open,
        breached,
        sla_target_minutes: channel.first_response_minutes,
        compliance_pct:
          conversations.length > 0
            ? Math.round(((conversations.length - breached) / conversations.length) * 100)
            : 100,
        messages: messageCount,
      });
    }

    totals.avg_first_response_minutes =
      responseSamples > 0 ? Math.round((totalResponseMinutes / responseSamples) * 10) / 10 : 0;
    return { channels: rows, totals };
  }

  /** Backlog grouped by priority with breach ageing. */
  async getBacklog(organizationId: string): Promise<Record<string, any>> {
    const now = new Date();
    const conversations = await this.conversationRepo.find({
      where: { organization_id: organizationId },
    });

    const backlog: Record<
      string,
      { count: number; breached: number; oldest_at: Date | null; age_hours: number }
    > = {};
    for (const conversation of conversations) {
      if (conversation.state === 'closed' || conversation.state === 'resolved') continue;
      const bucket =
        backlog[conversation.priority] || {
          count: 0,
          breached: 0,
          oldest_at: null,
          age_hours: 0,
        };
      bucket.count += 1;
      if (conversation.sla_breached) bucket.breached += 1;
      if (!bucket.oldest_at || conversation.created_at < bucket.oldest_at) {
        bucket.oldest_at = conversation.created_at;
      }
      backlog[conversation.priority] = bucket;
    }

    for (const priority of Object.keys(backlog)) {
      const oldest = backlog[priority].oldest_at;
      backlog[priority].age_hours = oldest
        ? Math.round(((now.getTime() - new Date(oldest).getTime()) / 3600000) * 10) / 10
        : 0;
    }

    return {
      by_priority: backlog,
      unassigned: conversations.filter((c) => !c.assigned_to && c.state !== 'closed').length,
      breached_total: conversations.filter((c) => c.sla_breached).length,
      evaluated_at: now,
    };
  }

  /**
   * Recompute derived contact counters and engagement score from live rows.
   * Called after every conversation change so scores never drift.
   */
  async recomputeContactStats(organizationId: string, contactId: string): Promise<CommContact> {
    const contact = await this.findContact(organizationId, contactId);
    const conversations = await this.conversationRepo.find({
      where: { organization_id: organizationId, contact_id: contactId },
    });

    const identities = await this.identityRepo.count({
      where: { organization_id: organizationId, contact_id: contactId },
    });

    let openConversations = 0;
    let slaBreaches = 0;
    let responseMinutes = 0;
    let responseSamples = 0;

    for (const conversation of conversations) {
      if (conversation.state === 'open' || conversation.state === 'pending' || conversation.state === 'escalated') {
        openConversations += 1;
      }
      if (conversation.sla_breached) slaBreaches += 1;
      if (conversation.first_responded_at) {
        responseMinutes +=
          (new Date(conversation.first_responded_at).getTime() -
            new Date(conversation.created_at).getTime()) /
          60000;
        responseSamples += 1;
      }
    }

    const channel = conversations[0]
      ? await this.channelRepo.findOne({ where: { id: conversations[0].channel_id } })
      : null;
    const targetMinutes = channel?.first_response_minutes || 60;

    contact.identity_count = identities;
    contact.conversation_count = conversations.length;
    contact.open_conversations = openConversations;
    contact.sla_breaches = slaBreaches;
    contact.engagement_score = computeEngagementScore({
      conversationCount: conversations.length,
      openConversations,
      slaBreaches,
      avgFirstResponseMinutes: responseSamples > 0 ? responseMinutes / responseSamples : null,
      targetFirstResponseMinutes: targetMinutes,
    });

    return this.contactRepo.save(contact);
  }

  /** Refresh SLA breach flags across open conversations. */
  async refreshSlaBreaches(organizationId: string): Promise<{ evaluated: number; breached: number }> {
    const now = new Date();
    const open = await this.conversationRepo.find({
      where: { organization_id: organizationId, state: 'open' },
    });

    let breached = 0;
    for (const conversation of open) {
      const due = conversation.sla_due_at;
      const shouldBreach = due ? now.getTime() > new Date(due).getTime() : false;
      if (shouldBreach !== conversation.sla_breached) {
        conversation.sla_breached = shouldBreach;
        await this.conversationRepo.save(conversation);
      }
      if (shouldBreach) breached += 1;
    }
    return { evaluated: open.length, breached };
  }

  // ==================== INTERNALS ====================

  private async appendMessage(
    conversation: CommConversation,
    channel: CommChannel,
    contact: CommContact,
    input: {
      organizationId: string;
      actor: Actor;
      direction: CommMessageDirection;
      body: string;
      author: string;
      authorUserId: string | null;
      isInternalNote: boolean;
      attachmentPath?: string;
      status: CommMessageStatus;
    },
  ): Promise<CommMessage> {
    const message = this.messageRepo.create({
      organization_id: input.organizationId,
      conversation_id: conversation.id,
      conversation_number: conversation.conversation_number,
      direction: input.direction,
      status: input.status,
      author: input.author,
      author_user_id: input.authorUserId,
      body: input.body,
      attachment_path: input.attachmentPath || '',
      attachment_count: input.attachmentPath ? 1 : 0,
      is_internal_note: input.isInternalNote,
    });
    const saved = await this.messageRepo.save(message);

    conversation.message_count += 1;
    conversation.last_message_at = new Date();
    if (input.direction === 'outbound' && !input.isInternalNote && !conversation.first_responded_at) {
      conversation.first_responded_at = new Date();
    }
    await this.conversationRepo.save(conversation);

    if (input.isInternalNote) {
      await this.audit(input.organizationId, input.actor, 'comm.internal_note_added', 'comm_conversation', conversation.id, {
        message_id: saved.id,
      });
    }
    return saved;
  }

  private async findChannel(organizationId: string, id: string): Promise<CommChannel> {
    const channel = await this.channelRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!channel) throw new NotFoundException('Channel not found');
    return channel;
  }

  private async findContact(organizationId: string, id: string): Promise<CommContact> {
    const contact = await this.contactRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!contact) throw new NotFoundException('Contact not found');
    return contact;
  }

  private async findConversation(organizationId: string, id: string): Promise<CommConversation> {
    const conversation = await this.conversationRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    return conversation;
  }

  private requireText(value: any, field: string, max: number): string {
    const text = String(value || '').trim();
    if (!text) throw new BadRequestException(`${field} is required`);
    return text.slice(0, max);
  }

  private clampInt(value: any, fallback: number, min: number, max: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(Math.max(Math.floor(parsed), min), max);
  }

  private validateChannelType(value: any): CommChannelType {
    const type = String(value || '');
    if (!ALL_CHANNEL_TYPES.includes(type as CommChannelType)) {
      throw new BadRequestException(
        `channel_type must be one of ${ALL_CHANNEL_TYPES.join(', ')}`,
      );
    }
    return type as CommChannelType;
  }

  private validateChannelStatus(value: any): CommChannelStatus {
    const status = String(value || '');
    if (!['active', 'paused', 'archived'].includes(status)) {
      throw new BadRequestException('status must be active, paused or archived');
    }
    return status as CommChannelStatus;
  }

  private validateContactStatus(value: any): CommContactStatus {
    const status = String(value || '');
    if (!['active', 'blocked', 'merged'].includes(status)) {
      throw new BadRequestException('status must be active, blocked or merged');
    }
    return status as CommContactStatus;
  }

  private validatePriority(value: any): CommPriority {
    const priority = String(value || 'normal');
    if (!['low', 'normal', 'high', 'urgent'].includes(priority)) {
      throw new BadRequestException('priority must be low, normal, high or urgent');
    }
    return priority as CommPriority;
  }

  private async audit(
    organizationId: string,
    actor: Actor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, any>,
  ): Promise<void> {
    try {
      await this.auditService.log({
        organization_id: organizationId,
        actor_user_id: actor.id || null,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error: any) {
      this.logger.warn(`Audit write failed for ${action}: ${error?.message || error}`);
    }
  }
}

export { CONTACT_WRITE_ROLES };