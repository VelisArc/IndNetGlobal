import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { NegotiationSession } from '../entities/negotiation-session.entity';
import { NegotiationMessage } from '../entities/negotiation-message.entity';
import { NegotiationTemplate } from '../entities/negotiation-template.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { ActivityService } from '../../activity/activity.service';
import { DomainEventsService } from '../../events/domain-events.service';

import { NegotiationSessionStatus, NegotiationType, NegotiationMode, NegotiationInitiator } from '../entities/negotiation-session.entity';
import { MessageType, MessageSender, MessageChannel } from '../entities/negotiation-message.entity';

export interface CreateSessionDto {
  supplier_id: string;
  supplier_name?: string;
  type: NegotiationType;
  mode?: NegotiationMode;
  initiator?: NegotiationInitiator;
  context?: any;
  objectives?: any;
  ai_configuration?: any;
  supplier_communication?: any;
  template_id?: string;
  strategy_id?: string;
  purchase_order_id?: string;
  contract_id?: string;
  requisition_id?: string;
  assigned_to?: string;
  expires_at?: Date;
}

export interface SessionListFilters {
  status?: NegotiationSessionStatus | 'all';
  type?: NegotiationType;
  supplier_id?: string;
  assigned_to?: string;
  date_from?: Date;
  date_to?: Date;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: 'created_at' | 'updated_at' | 'session_number' | 'status';
  sortOrder?: 'ASC' | 'DESC';
}

export interface SessionSummary {
  total: number;
  by_status: Record<NegotiationSessionStatus, number>;
  by_type: Record<NegotiationType, number>;
  total_savings: number;
  average_savings_percentage: number;
  average_rounds: number;
  active_sessions: number;
}

@Injectable()
export class NegotiationSessionManager {
  private readonly logger = new Logger(NegotiationSessionManager.name);

  constructor(
    @InjectRepository(NegotiationSession)
    private readonly sessionRepo: Repository<NegotiationSession>,
    @InjectRepository(NegotiationMessage)
    private readonly messageRepo: Repository<NegotiationMessage>,
    @InjectRepository(NegotiationTemplate)
    private readonly templateRepo: Repository<NegotiationTemplate>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly activityService: ActivityService,
    private readonly domainEventsService: DomainEventsService,
  ) {}

  /**
   * Create a new negotiation session
   */
  async createSession(
    organizationId: string,
    userId: string,
    dto: CreateSessionDto
  ): Promise<NegotiationSession> {
    // Generate session number
    const sessionNumber = await this.generateSessionNumber(organizationId);

    // Apply template if provided
    let templateContext: any = {};
    let templateObjectives: any = {};
    let templateAiConfig: any = {};
    
    if (dto.template_id) {
      const template = await this.templateRepo.findOne({
        where: { id: dto.template_id, organization_id: organizationId },
      });
      if (template) {
        templateContext = template.default_context || {};
        templateObjectives = template.default_objectives || {};
        templateAiConfig = template.ai_configuration || {};
      }
    }

    // Merge template with provided data
    const context = { ...templateContext, ...dto.context };
    const objectives = { ...templateObjectives, ...dto.objectives };
    const aiConfiguration = { ...templateAiConfig, ...dto.ai_configuration };

    // Set defaults
    const mode = dto.mode || NegotiationMode.ASSISTED;
    const initiator = dto.initiator || NegotiationInitiator.BUYER;

    const session = this.sessionRepo.create({
      organization_id: organizationId,
      supplier_id: dto.supplier_id,
      session_number: sessionNumber,
      type: dto.type,
      status: NegotiationSessionStatus.DRAFT,
      mode,
      initiator,
      strategy_id: dto.strategy_id,
      template_id: dto.template_id,
      purchase_order_id: dto.purchase_order_id,
      contract_id: dto.contract_id,
      requisition_id: dto.requisition_id,
      context,
      objectives,
      ai_configuration: aiConfiguration,
      supplier_communication: dto.supplier_communication || {},
      current_state: {
        round: 0,
        current_offer: null,
        last_counter_offer: null,
        best_offer: null,
        concessions_made: [],
        supplier_concessions: [],
        issues_resolved: [],
        issues_pending: [],
        deadlock_detected: false,
      },
      assigned_to: dto.assigned_to,
      expires_at: dto.expires_at,
      created_by: userId,
    });

    const saved = await this.sessionRepo.save(session);

    // Create initial system message
    await this.createSystemMessage(saved.id, organizationId, userId, {
      type: MessageType.SYSTEM_NOTIFICATION,
      content: `Negotiation session ${sessionNumber} created for ${dto.type} negotiation`,
    });

    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: 'negotiation_session_created',
      resource_type: 'negotiation_session',
      resource_id: saved.id,
      metadata: {
        session_number: sessionNumber,
        supplier_id: dto.supplier_id,
        type: dto.type,
        mode,
      },
    });

    // Emit domain event
    await this.domainEventsService.emit({
      organization_id: organizationId,
      event_type: 'negotiation.session.created',
      data: { sessionId: saved.id, sessionNumber, supplierId: dto.supplier_id },
    });

    return saved;
  }

  /**
   * Get a session by ID
   */
  async getSession(
    organizationId: string,
    sessionId: string,
    userId: string
  ): Promise<NegotiationSession> {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, organization_id: organizationId },
      relations: ['strategy', 'creator', 'assignee'],
    });

    if (!session) {
      throw new NotFoundException('Negotiation session not found');
    }

    return session;
  }

  /**
   * Get session with messages
   */
  async getSessionWithMessages(
    organizationId: string,
    sessionId: string,
    userId: string,
    messageLimit: number = 100
  ): Promise<{ session: NegotiationSession; messages: NegotiationMessage[] }> {
    const session = await this.getSession(organizationId, sessionId, userId);
    
    const messages = await this.messageRepo.find({
      where: { session_id: sessionId, organization_id: organizationId },
      order: { round_number: 'ASC', created_at: 'ASC' },
      take: messageLimit,
    });

    return { session, messages };
  }

  /**
   * List sessions with filters
   */
  async listSessions(
    organizationId: string,
    userId: string,
    filters: SessionListFilters = {}
  ): Promise<{ sessions: NegotiationSession[]; total: number }> {
    const {
      status,
      type,
      supplier_id,
      assigned_to,
      date_from,
      date_to,
      search,
      page = 1,
      limit = 20,
      sortBy = 'created_at',
      sortOrder = 'DESC',
    } = filters;

    const query = this.sessionRepo.createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });

    if (status && status !== 'all') {
      query.andWhere('s.status = :status', { status });
    }

    if (type) {
      query.andWhere('s.type = :type', { type });
    }

    if (supplier_id) {
      query.andWhere('s.supplier_id = :supplier_id', { supplier_id });
    }

    if (assigned_to) {
      query.andWhere('s.assigned_to = :assigned_to', { assigned_to });
    }

    if (date_from) {
      query.andWhere('s.created_at >= :date_from', { date_from });
    }

    if (date_to) {
      query.andWhere('s.created_at <= :date_to', { date_to });
    }

    if (search) {
      query.andWhere(
        '(s.session_number ILIKE :search OR s.supplier_id::text ILIKE :search)',
        { search: `%${search}%` }
      );
    }

    query.orderBy(`s.${sortBy}`, sortOrder);
    query.skip((page - 1) * limit);
    query.take(limit);

    const [sessions, total] = await query.getManyAndCount();

    return { sessions, total };
  }

  /**
   * Update session
   */
  async updateSession(
    organizationId: string,
    sessionId: string,
    userId: string,
    updates: Partial<NegotiationSession>
  ): Promise<NegotiationSession> {
    const session = await this.getSession(organizationId, sessionId, userId);

    // Prevent updates to certain fields
    const { id, organization_id, session_number, created_at, created_by, ...allowedUpdates } = updates;

    Object.assign(session, allowedUpdates);
    const saved = await this.sessionRepo.save(session);

    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: 'negotiation_session_updated',
      resource_type: 'negotiation_session',
      resource_id: sessionId,
      metadata: { updates: Object.keys(allowedUpdates) },
    });

    return saved;
  }

  /**
   * Start negotiation session
   */
  async startSession(
    organizationId: string,
    sessionId: string,
    userId: string
  ): Promise<NegotiationSession> {
    const session = await this.getSession(organizationId, sessionId, userId);

    if (session.status !== NegotiationSessionStatus.DRAFT) {
      throw new BadRequestException(`Cannot start session with status: ${session.status}`);
    }

    session.status = session.initiator === NegotiationInitiator.BUYER 
      ? NegotiationSessionStatus.IN_PROGRESS 
      : NegotiationSessionStatus.PENDING_SUPPLIER;
    session.started_at = new Date();

    const saved = await this.sessionRepo.save(session);

    // Send notification to supplier if pending
    if (session.status === NegotiationSessionStatus.PENDING_SUPPLIER) {
      await this.notifySupplier(saved, 'negotiation_invitation', {
        session_number: saved.session_number,
        type: saved.type,
        context: saved.context,
      });
    }

    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: 'negotiation_session_started',
      resource_type: 'negotiation_session',
      resource_id: sessionId,
      metadata: { status: session.status },
    });

    await this.domainEventsService.emit({
      organization_id: organizationId,
      event_type: 'negotiation.session.started',
      data: { sessionId, status: session.status },
    });

    return saved;
  }

  /**
   * Submit offer
   */
  async submitOffer(
    organizationId: string,
    sessionId: string,
    userId: string,
    offer: any,
    isCounterOffer: boolean = false
  ): Promise<NegotiationSession> {
    const session = await this.getSession(organizationId, sessionId, userId);

    if (![NegotiationSessionStatus.IN_PROGRESS, NegotiationSessionStatus.PENDING_SUPPLIER].includes(session.status)) {
      throw new BadRequestException(`Cannot submit offer in status: ${session.status}`);
    }

    const round = (session.current_state?.round || 0) + 1;
    
    // Create message for the offer
    await this.createMessage(organizationId, sessionId, userId, {
      type: isCounterOffer ? MessageType.COUNTER_OFFER : MessageType.OFFER,
      sender: MessageSender.BUYER,
      round_number: round,
      content: isCounterOffer ? 'Counter-offer submitted' : 'Offer submitted',
      structured_data: { offer_details: offer },
      is_ai_generated: false,
    });

    // Update session state
    session.current_state = {
      ...session.current_state,
      round,
      current_offer: offer,
      last_counter_offer: isCounterOffer ? offer : session.current_state?.last_counter_offer,
      best_offer: this.determineBestOffer(session.current_state?.best_offer, offer, session.objectives),
    };
    session.total_rounds = round;
    session.messages_exchanged = (session.messages_exchanged || 0) + 1;

    if (session.status === NegotiationSessionStatus.PENDING_SUPPLIER) {
      session.status = NegotiationSessionStatus.IN_PROGRESS;
    }

    const saved = await this.sessionRepo.save(session);

    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: isCounterOffer ? 'negotiation_counter_offer_submitted' : 'negotiation_offer_submitted',
      resource_type: 'negotiation_session',
      resource_id: sessionId,
      metadata: { round, offer, is_counter_offer: isCounterOffer },
    });

    // Notify supplier
    await this.notifySupplier(saved, 'offer_received', {
      session_number: saved.session_number,
      round,
      offer,
      is_counter_offer: isCounterOffer,
    });

    return saved;
  }

  /**
   * Receive supplier response
   */
  async receiveSupplierResponse(
    organizationId: string,
    sessionId: string,
    response: {
      type: MessageType;
      content: string;
      structured_data?: any;
      sender_user_id?: string;
      channel?: MessageChannel;
    }
  ): Promise<NegotiationSession> {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, organization_id: organizationId },
    });

    if (!session) {
      throw new NotFoundException('Negotiation session not found');
    }

    const round = session.current_state?.round || 1;

    // Create supplier message
    await this.createMessage(organizationId, sessionId, response.sender_user_id || 'supplier', {
      type: response.type,
      sender: MessageSender.SUPPLIER,
      channel: response.channel || MessageChannel.PORTAL,
      round_number: round,
      content: response.content,
      structured_data: response.structured_data,
      sender_user_id: response.sender_user_id,
      is_ai_generated: false,
    });

    // Update session state based on response type
    if (response.type === MessageType.COUNTER_OFFER && response.structured_data?.offer_details) {
      session.current_state = {
        ...session.current_state,
        last_counter_offer: response.structured_data.offer_details,
        supplier_concessions: [
          ...(session.current_state?.supplier_concessions || []),
          {
            round,
            concession: response.structured_data.concession_details?.description || 'Counter-offer received',
            value_given: response.structured_data.concession_details?.value_given,
            value_received: response.structured_data.concession_details?.value_received,
          },
        ],
      };
    } else if (response.type === MessageType.ACCEPTANCE) {
      session.status = NegotiationSessionStatus.COMPLETED;
      session.completed_at = new Date();
    } else if (response.type === MessageType.REJECTION) {
      session.current_state = {
        ...session.current_state,
        issues_pending: [...(session.current_state?.issues_pending || []), 'Supplier rejected offer'],
      };
    } else if (response.type === MessageType.CONCESSION) {
      session.current_state = {
        ...session.current_state,
        supplier_concessions: [
          ...(session.current_state?.supplier_concessions || []),
          {
            round,
            concession: response.structured_data?.concession_details?.description || 'Concession received',
            value_given: response.structured_data?.concession_details?.value_given,
            value_received: response.structured_data?.concession_details?.value_received,
          },
        ],
      };
    }

    session.messages_exchanged = (session.messages_exchanged || 0) + 1;
    const saved = await this.sessionRepo.save(session);

    // Check for deadlock
    await this.checkDeadlock(organizationId, saved.id);

    await this.auditService.log({
      organization_id: organizationId,
      userId: response.sender_user_id || 'system',
      action: 'negotiation_supplier_response',
      resource_type: 'negotiation_session',
      resource_id: sessionId,
      metadata: { round, response_type: response.type },
    });

    return saved;
  }

  /**
   * Make concession
   */
  async makeConcession(
    organizationId: string,
    sessionId: string,
    userId: string,
    concession: {
      description: string;
      value_given: any;
      value_received?: any;
      issue: string;
    }
  ): Promise<NegotiationSession> {
    const session = await this.getSession(organizationId, sessionId, userId);

    const round = session.current_state?.round || 1;

    await this.createMessage(organizationId, sessionId, userId, {
      type: MessageType.CONCESSION,
      sender: MessageSender.BUYER,
      round_number: round,
      content: `Concession made: ${concession.description}`,
      structured_data: { concession_details: concession },
    });

    session.current_state = {
      ...session.current_state,
      concessions_made: [
        ...(session.current_state?.concessions_made || []),
        {
          round,
          concession: concession.description,
          value_given: concession.value_given,
          value_received: concession.value_received,
          issue: concession.issue,
        } as any,
      ],
    };

    const saved = await this.sessionRepo.save(session);

    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: 'negotiation_concession_made',
      resource_type: 'negotiation_session',
      resource_id: sessionId,
      metadata: { round, concession },
    });

    return saved;
  }

  /**
   * Complete session
   */
  async completeSession(
    organizationId: string,
    sessionId: string,
    userId: string,
    outcome: {
      status: 'agreement_reached' | 'partial_agreement' | 'no_agreement' | 'walk_away_buyer' | 'walk_away_supplier';
      final_terms?: any;
      agreed_concessions?: any[];
      unresolved_issues?: any[];
      estimated_savings?: number;
      savings_percentage?: number;
      final_value?: number;
    }
  ): Promise<NegotiationSession> {
    const session = await this.getSession(organizationId, sessionId, userId);

    session.status = outcome.status === 'agreement_reached' || outcome.status === 'partial_agreement'
      ? NegotiationSessionStatus.COMPLETED
      : NegotiationSessionStatus.FAILED;
    session.completed_at = new Date();
    session.estimated_savings = outcome.estimated_savings;
    session.savings_percentage = outcome.savings_percentage;
    session.final_value = outcome.final_value;

    const saved = await this.sessionRepo.save(session);

    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: 'negotiation_session_completed',
      resource_type: 'negotiation_session',
      resource_id: sessionId,
      metadata: { outcome: outcome.status, estimated_savings: outcome.estimated_savings },
    });

    await this.domainEventsService.emit({
      organization_id: organizationId,
      event_type: 'negotiation.session.completed',
      data: { sessionId, outcome: outcome.status, estimatedSavings: outcome.estimated_savings },
    });

    return saved;
  }

  /**
   * Pause session
   */
  async pauseSession(
    organizationId: string,
    sessionId: string,
    userId: string,
    reason: string
  ): Promise<NegotiationSession> {
    const session = await this.getSession(organizationId, sessionId, userId);

    if (session.status !== NegotiationSessionStatus.IN_PROGRESS) {
      throw new BadRequestException(`Cannot pause session with status: ${session.status}`);
    }

    session.status = NegotiationSessionStatus.PAUSED;
    session.paused_at = new Date();
    session.paused_by = userId;
    session.pause_reason = reason;

    const saved = await this.sessionRepo.save(session);

    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: 'negotiation_session_paused',
      resource_type: 'negotiation_session',
      resource_id: sessionId,
      metadata: { reason },
    });

    return saved;
  }

  /**
   * Resume session
   */
  async resumeSession(
    organizationId: string,
    sessionId: string,
    userId: string
  ): Promise<NegotiationSession> {
    const session = await this.getSession(organizationId, sessionId, userId);

    if (session.status !== NegotiationSessionStatus.PAUSED) {
      throw new BadRequestException(`Cannot resume session with status: ${session.status}`);
    }

    session.status = NegotiationSessionStatus.IN_PROGRESS;
    session.paused_at = null;
    session.pause_reason = null;

    const saved = await this.sessionRepo.save(session);

    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: 'negotiation_session_resumed',
      resource_type: 'negotiation_session',
      resource_id: sessionId,
    });

    return saved;
  }

  /**
   * Cancel session
   */
  async cancelSession(
    organizationId: string,
    sessionId: string,
    userId: string,
    reason: string
  ): Promise<NegotiationSession> {
    const session = await this.getSession(organizationId, sessionId, userId);

    if ([NegotiationSessionStatus.COMPLETED, NegotiationSessionStatus.CANCELLED].includes(session.status)) {
      throw new BadRequestException(`Cannot cancel session with status: ${session.status}`);
    }

    session.status = NegotiationSessionStatus.CANCELLED;
    session.completed_at = new Date();

    const saved = await this.sessionRepo.save(session);

    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: 'negotiation_session_cancelled',
      resource_type: 'negotiation_session',
      resource_id: sessionId,
      metadata: { reason },
    });

    return saved;
  }

  /**
   * Get session summary/statistics
   */
  async getSessionSummary(
    organizationId: string,
    userId: string,
    dateFrom?: Date,
    dateTo?: Date
  ): Promise<SessionSummary> {
    const query = this.sessionRepo.createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });

    if (dateFrom) {
      query.andWhere('s.created_at >= :dateFrom', { dateFrom });
    }
    if (dateTo) {
      query.andWhere('s.created_at <= :dateTo', { dateTo });
    }

    const sessions = await query.getMany();

    const byStatus: Record<NegotiationSessionStatus, number> = {
      [NegotiationSessionStatus.DRAFT]: 0,
      [NegotiationSessionStatus.PENDING_SUPPLIER]: 0,
      [NegotiationSessionStatus.IN_PROGRESS]: 0,
      [NegotiationSessionStatus.PAUSED]: 0,
      [NegotiationSessionStatus.COMPLETED]: 0,
      [NegotiationSessionStatus.FAILED]: 0,
      [NegotiationSessionStatus.CANCELLED]: 0,
      [NegotiationSessionStatus.EXPIRED]: 0,
    };

    const byType: Record<NegotiationType, number> = {
      [NegotiationType.PRICE]: 0,
      [NegotiationType.VOLUME_DISCOUNT]: 0,
      [NegotiationType.PAYMENT_TERMS]: 0,
      [NegotiationType.DELIVERY_TERMS]: 0,
      [NegotiationType.CONTRACT_RENEWAL]: 0,
      [NegotiationType.NEW_CONTRACT]: 0,
      [NegotiationType.DISPUTE_RESOLUTION]: 0,
      [NegotiationType.SERVICE_LEVEL]: 0,
      [NegotiationType.WARRANTY_TERMS]: 0,
      [NegotiationType.CUSTOM]: 0,
    };

    let totalSavings = 0;
    let totalSavingsPct = 0;
    let totalRounds = 0;
    let completedCount = 0;
    let activeCount = 0;

    for (const session of sessions) {
      byStatus[session.status]++;
      byType[session.type]++;
      
      if (session.estimated_savings) totalSavings += session.estimated_savings;
      if (session.savings_percentage) totalSavingsPct += session.savings_percentage;
      if (session.total_rounds) totalRounds += session.total_rounds;
      
      if (session.status === NegotiationSessionStatus.COMPLETED) completedCount++;
      if ([NegotiationSessionStatus.IN_PROGRESS, NegotiationSessionStatus.PENDING_SUPPLIER].includes(session.status)) {
        activeCount++;
      }
    }

    return {
      total: sessions.length,
      by_status: byStatus,
      by_type: byType,
      total_savings: Math.round(totalSavings * 100) / 100,
      average_savings_percentage: completedCount > 0 ? Math.round((totalSavingsPct / completedCount) * 100) / 100 : 0,
      average_rounds: completedCount > 0 ? Math.round((totalRounds / completedCount) * 100) / 100 : 0,
      active_sessions: activeCount,
    };
  }

  // ==================== Private Methods ====================

  private async generateSessionNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `NEG-${year}-`;
    
    const lastSession = await this.sessionRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId })
      .andWhere('s.session_number LIKE :prefix', { prefix: `${prefix}%` })
      .orderBy('s.session_number', 'DESC')
      .getOne();

    let sequence = 1;
    if (lastSession) {
      const lastNumber = parseInt(lastSession.session_number.replace(prefix, ''), 10);
      sequence = lastNumber + 1;
    }

    return `${prefix}${sequence.toString().padStart(4, '0')}`;
  }

  private async createMessage(
    organizationId: string,
    sessionId: string,
    userId: string,
    data: {
      type: MessageType;
      sender: MessageSender;
      channel?: MessageChannel;
      round_number: number;
      content: string;
      structured_data?: any;
      sender_user_id?: string;
      is_ai_generated?: boolean;
      ai_generation_metadata?: any;
      attachments?: any[];
      requires_response?: boolean;
      response_deadline?: Date;
      reply_to_message_id?: string;
    }
  ): Promise<NegotiationMessage> {
    const message = this.messageRepo.create({
      organization_id: organizationId,
      session_id: sessionId,
      round_number: data.round_number,
      type: data.type,
      sender: data.sender,
      channel: data.channel || MessageChannel.PORTAL,
      sender_user_id: data.sender_user_id || userId,
      content: data.content,
      structured_data: data.structured_data,
      is_ai_generated: data.is_ai_generated || false,
      ai_generation_metadata: data.ai_generation_metadata,
      attachments: data.attachments,
      requires_response: data.requires_response || false,
      response_deadline: data.response_deadline,
      reply_to_message_id: data.reply_to_message_id,
    });

    return this.messageRepo.save(message);
  }

  private async createSystemMessage(
    sessionId: string,
    organizationId: string,
    userId: string,
    data: { type: MessageType; content: string }
  ): Promise<NegotiationMessage> {
    return this.createMessage(organizationId, sessionId, userId, {
      ...data,
      sender: MessageSender.SYSTEM,
      channel: MessageChannel.PORTAL,
      round_number: 0,
      sender_user_id: userId,
    });
  }

  private determineBestOffer(currentBest: any, newOffer: any, objectives: any): any {
    if (!currentBest) return newOffer;
    if (!objectives?.targets) return newOffer;

    // Compare based on primary objective
    const primaryTarget = objectives.targets.find((t: any) => t.priority === 'critical') || objectives.targets[0];
    if (!primaryTarget) return newOffer;

    const metric = primaryTarget.metric;
    const currentValue = currentBest?.[metric];
    const newValue = newOffer?.[metric];
    
    if (currentValue === undefined || newValue === undefined) return newOffer;

    // For price, lower is better; for other metrics, depends on target
    const isPrice = metric.toLowerCase().includes('price') || metric.toLowerCase().includes('cost');
    
    if (isPrice) {
      return newValue < currentValue ? newOffer : currentBest;
    }
    
    return newOffer; // Simplified - would need more sophisticated comparison
  }

  private async notifySupplier(
    session: NegotiationSession,
    notificationType: string,
    data: any
  ): Promise<void> {
    // This would integrate with messaging/notification system
    this.logger.log(`Notifying supplier ${session.supplier_id} for session ${session.session_number}: ${notificationType}`);
    
    // Emit event for notification service
    this.eventEmitter.emit('negotiation.supplier.notify', {
      supplierId: session.supplier_id,
      sessionId: session.id,
      type: notificationType,
      data,
    });
  }

  private async checkDeadlock(organizationId: string, sessionId: string): Promise<void> {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, organization_id: organizationId },
    });

    if (!session) return;

    const concessionsMade = session.current_state?.concessions_made?.length || 0;
    const supplierConcessions = session.current_state?.supplier_concessions?.length || 0;
    const round = session.current_state?.round || 0;

    // Detect deadlock: no concessions for 3+ rounds
    if (round >= 5 && concessionsMade === 0 && supplierConcessions === 0) {
      session.current_state = {
        ...session.current_state,
        deadlock_detected: true,
        deadlock_reason: 'No concessions exchanged for multiple rounds',
      };
      await this.sessionRepo.save(session);

      this.eventEmitter.emit('negotiation.deadlock.detected', {
        organizationId,
        sessionId,
        round,
      });
    }
  }

  // Scheduled tasks
  @Cron(CronExpression.EVERY_HOUR)
  async checkExpiredSessions(): Promise<void> {
    const expiredSessions = await this.sessionRepo.find({
      where: {
        status: In([
          NegotiationSessionStatus.IN_PROGRESS,
          NegotiationSessionStatus.PENDING_SUPPLIER,
          NegotiationSessionStatus.PAUSED,
        ]),
        expires_at: LessThanOrEqual(new Date()),
      },
    });

    for (const session of expiredSessions) {
      session.status = NegotiationSessionStatus.EXPIRED;
      session.completed_at = new Date();
      await this.sessionRepo.save(session);

      await this.domainEventsService.emit({
        organization_id: session.organization_id,
        event_type: 'negotiation.session.expired',
        data: { sessionId: session.id },
      });
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async sendSessionReminders(): Promise<void> {
    // Send reminders for sessions pending supplier response > 24h
    const pendingSessions = await this.sessionRepo.find({
      where: {
        status: NegotiationSessionStatus.PENDING_SUPPLIER,
        updated_at: LessThanOrEqual(new Date(Date.now() - 24 * 60 * 60 * 1000)),
      },
    });

    for (const session of pendingSessions) {
      await this.notifySupplier(session, 'negotiation_reminder', {
        session_number: session.session_number,
        days_pending: Math.floor((Date.now() - session.updated_at.getTime()) / (24 * 60 * 60 * 1000)),
      });
    }
  }
}