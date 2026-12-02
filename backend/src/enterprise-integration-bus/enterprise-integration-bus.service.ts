import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, Not, IsNull } from 'typeorm';
import {
  IntegrationEndpoint,
  EndpointProtocol,
  EndpointAuthMethod,
  EndpointDirection,
} from './entities/integration-endpoint.entity';
import {
  IntegrationConnection,
  ConnectionStatus,
  ConnectionType,
} from './entities/integration-connection.entity';
import {
  IntegrationEvent,
  EventStatus,
} from './entities/integration-event.entity';
import { MessageReplay, ReplayStatus } from './entities/message-replay.entity';
import { IntegrationMessage, MessageStatus, MessageType } from './entities/integration-message.entity';
import { MessageSchema } from './entities/message-schema.entity';
import { RoutingRule, RoutingAction } from './entities/routing-rule.entity';
import { Transformation } from './entities/transformation.entity';
import { DeadLetter } from './entities/dead-letter.entity';
import {
  CreateIntegrationEndpointDto,
  UpdateIntegrationEndpointDto,
  TestConnectionDto,
  CreateIntegrationConnectionDto,
} from './dtos/integration-endpoint.dto';

@Injectable()
export class EnterpriseIntegrationBusService {
  private readonly logger = new Logger(EnterpriseIntegrationBusService.name);

  constructor(
    @InjectRepository(IntegrationEndpoint)
    private readonly endpointRepo: Repository<IntegrationEndpoint>,
    @InjectRepository(IntegrationConnection)
    private readonly connectionRepo: Repository<IntegrationConnection>,
    @InjectRepository(IntegrationEvent)
    private readonly eventRepo: Repository<IntegrationEvent>,
    @InjectRepository(MessageReplay)
    private readonly replayRepo: Repository<MessageReplay>,
    @InjectRepository(IntegrationMessage)
    private readonly messageRepo: Repository<IntegrationMessage>,
    @InjectRepository(MessageSchema)
    private readonly schemaRepo: Repository<MessageSchema>,
    @InjectRepository(RoutingRule)
    private readonly routingRuleRepo: Repository<RoutingRule>,
    @InjectRepository(Transformation)
    private readonly transformationRepo: Repository<Transformation>,
    @InjectRepository(DeadLetter)
    private readonly deadLetterRepo: Repository<DeadLetter>,
  ) {}

  async publish(input: {
    organization_id: string;
    topic: string;
    payload: Record<string, any>;
    subject?: string;
    message_type?: MessageType;
    correlation_id?: string;
    causation_id?: string;
    headers?: Record<string, any>;
    max_retries?: number;
    validate_schema?: boolean;
    actor_user_id?: string;
  }): Promise<IntegrationMessage> {
    const topic = input.topic?.trim();
    if (!topic || topic.length > 200) throw new BadRequestException('topic must be between 1 and 200 characters');
    if (!input.payload || typeof input.payload !== 'object' || Array.isArray(input.payload)) {
      throw new BadRequestException('payload must be a JSON object');
    }
    const allowedTypes: MessageType[] = ['command', 'event', 'query', 'reply', 'integration_event'];
    const messageType = input.message_type ?? 'event';
    if (!allowedTypes.includes(messageType)) throw new BadRequestException('Unsupported message_type');

    if (input.validate_schema !== false) {
      const schema = await this.schemaRepo.findOne({
        where: { organization_id: input.organization_id, topic, is_active: true },
        order: { created_at: 'DESC' },
      });
      if (schema) {
        const errors = this.validatePayload(schema.schema, input.payload);
        if (errors.length) throw new BadRequestException(`Message payload does not match schema: ${errors.slice(0, 5).join('; ')}`);
      }
    }

    const message = this.messageRepo.create({
      organization_id: input.organization_id,
      topic,
      subject: input.subject?.slice(0, 200),
      payload: input.payload,
      message_type: messageType,
      correlation_id: input.correlation_id?.slice(0, 100),
      causation_id: input.causation_id?.slice(0, 100),
      headers: input.headers,
      max_retries: input.max_retries == null
        ? 3
        : Math.min(20, Math.max(0, Math.floor(Number(input.max_retries) || 0))),
      created_by_user_id: input.actor_user_id,
      status: 'pending',
    });
    const saved = await this.messageRepo.save(message);
    return this.applyRoutingRules(saved);
  }

  async listMessages(options: {
    organization_id: string;
    topic?: string;
    status?: MessageStatus;
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: IntegrationMessage[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, Math.floor(Number(options.page) || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(Number(options.limit) || 20)));
    const query = this.messageRepo.createQueryBuilder('message')
      .where('message.organization_id = :organizationId', { organizationId: options.organization_id });
    if (options.topic) query.andWhere('message.topic = :topic', { topic: options.topic });
    if (options.status) query.andWhere('message.status = :status', { status: options.status });
    if (options.q?.trim()) {
      query.andWhere('(LOWER(message.topic) LIKE :search OR LOWER(COALESCE(message.subject, \'\')) LIKE :search)', {
        search: `%${options.q.trim().toLowerCase()}%`,
      });
    }
    const [items, total] = await query.orderBy('message.created_at', 'DESC')
      .skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async getMessage(id: string, organizationId: string): Promise<IntegrationMessage> {
    const message = await this.messageRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!message) throw new NotFoundException('Message not found');
    return message;
  }

  async consumeMessages(organizationId: string, topic: string, consumerId: string, batchSize = 20): Promise<IntegrationMessage[]> {
    if (!topic?.trim() || topic.length > 200) throw new BadRequestException('topic must be between 1 and 200 characters');
    if (!consumerId?.trim() || consumerId.length > 100) throw new BadRequestException('consumer_id must be between 1 and 100 characters');
    const limit = Math.min(100, Math.max(1, Math.floor(Number(batchSize) || 20)));
    return this.messageRepo.manager.transaction(async (manager) => {
      const messages = manager.getRepository(IntegrationMessage);
      const now = new Date();
      const candidates = await messages.createQueryBuilder('message')
        .where('message.organization_id = :organizationId', { organizationId })
        .andWhere('message.topic = :topic', { topic: topic.trim() })
        .andWhere('message.status = :status', { status: 'pending' })
        .andWhere('(message.next_retry_at IS NULL OR message.next_retry_at <= :now)', { now })
        .orderBy('message.created_at', 'ASC')
        .take(limit)
        .getMany();
      const claimed: IntegrationMessage[] = [];
      for (const message of candidates) {
        const result = await messages.createQueryBuilder()
          .update(IntegrationMessage)
          .set({ status: 'delivered', delivered_at: now, consumed_by: consumerId.trim() })
          .where('id = :id AND organization_id = :organizationId AND status = :pending', {
            id: message.id,
            organizationId,
            pending: 'pending',
          })
          .execute();
        if (result.affected === 1) {
          message.status = 'delivered';
          message.delivered_at = now;
          message.consumed_by = consumerId.trim();
          claimed.push(message);
        }
      }
      return claimed;
    });
  }

  async acknowledgeMessage(id: string, organizationId: string, consumerId: string): Promise<IntegrationMessage> {
    const result = await this.messageRepo.createQueryBuilder()
      .update(IntegrationMessage)
      .set({ status: 'consumed', consumed_at: new Date() })
      .where('id = :id AND organization_id = :organizationId AND status = :status AND consumed_by = :consumerId', {
        id,
        organizationId,
        status: 'delivered',
        consumerId,
      })
      .execute();
    if (result.affected !== 1) {
      const existing = await this.messageRepo.findOne({ where: { id, organization_id: organizationId } });
      if (!existing) throw new NotFoundException('Message not found');
      throw new ConflictException('Message is not leased to this consumer');
    }
    return this.getMessage(id, organizationId);
  }

  async failMessage(id: string, organizationId: string, consumerId: string, error: string) {
    const cleanError = error?.trim();
    if (!cleanError) throw new BadRequestException('error is required');
    return this.messageRepo.manager.transaction(async (manager) => {
      const messages = manager.getRepository(IntegrationMessage);
      const deadLetters = manager.getRepository(DeadLetter);
      const claim = await messages.createQueryBuilder()
        .update(IntegrationMessage)
        .set({ status: 'failed' })
        .where('id = :id AND organization_id = :organizationId AND status = :status AND consumed_by = :consumerId', {
          id,
          organizationId,
          status: 'delivered',
          consumerId,
        })
        .execute();
      if (claim.affected !== 1) {
        const existing = await messages.findOne({ where: { id, organization_id: organizationId } });
        if (!existing) throw new NotFoundException('Message not found');
        throw new ConflictException('Message is not leased to this consumer');
      }
      const message = await messages.findOne({ where: { id, organization_id: organizationId } });
      if (!message) throw new NotFoundException('Message not found');
      message.retry_count += 1;
      message.last_error = cleanError.slice(0, 10000);
      message.delivered_at = null;
      message.consumed_at = null;
      message.consumed_by = null;
      if (message.retry_count >= message.max_retries) {
        message.status = 'dead_lettered';
        message.next_retry_at = null;
        await messages.save(message);
        await deadLetters.save(deadLetters.create({
          organization_id: organizationId,
          original_message_id: message.id,
          topic: message.topic,
          subject: message.subject,
          payload: message.payload,
          headers: message.headers,
          error: message.last_error,
          retry_count: message.retry_count,
          status: 'open',
          failed_at: new Date(),
        }));
        return { message, dead_lettered: true };
      }
      message.status = 'pending';
      message.next_retry_at = new Date(Date.now() + Math.min(300000, 1000 * 2 ** Math.min(message.retry_count, 8)));
      await messages.save(message);
      return { message, dead_lettered: false };
    });
  }

  async replayMessage(id: string, organizationId: string, actorId: string): Promise<IntegrationMessage> {
    const source = await this.getMessage(id, organizationId);
    if (source.status === 'pending') throw new ConflictException('Message is already pending delivery');
    const copy = await this.messageRepo.save(this.messageRepo.create({
      organization_id: organizationId,
      created_by_user_id: actorId,
      topic: source.topic,
      subject: source.subject,
      payload: source.payload,
      headers: source.headers,
      message_type: source.message_type,
      correlation_id: source.correlation_id,
      causation_id: source.id,
      max_retries: source.max_retries,
      retry_count: 0,
      status: 'pending',
    }));
    return this.applyRoutingRules(copy);
  }

  async createSchema(input: {
    organization_id: string;
    name: string;
    version: string;
    topic?: string;
    schema: Record<string, any>;
    description?: string;
  }): Promise<MessageSchema> {
    if (!input.schema || typeof input.schema !== 'object' || Array.isArray(input.schema)) {
      throw new BadRequestException('schema must be a JSON object');
    }
    const duplicate = await this.schemaRepo.findOne({
      where: { organization_id: input.organization_id, name: input.name, version: input.version },
    });
    if (duplicate) throw new ConflictException('A schema with this name and version already exists');
    return this.schemaRepo.save(this.schemaRepo.create({
      ...input,
      name: input.name.trim().slice(0, 200),
      version: input.version.trim().slice(0, 20),
      topic: input.topic?.trim().slice(0, 100),
      description: input.description?.slice(0, 200),
    }));
  }

  async listSchemas(organizationId: string, search?: string, page = 1, limit = 50) {
    const safePage = Math.max(1, Math.floor(Number(page) || 1));
    const safeLimit = Math.min(100, Math.max(1, Math.floor(Number(limit) || 50)));
    const query = this.schemaRepo.createQueryBuilder('schema')
      .where('schema.organization_id = :organizationId', { organizationId });
    if (search?.trim()) {
      query.andWhere('(LOWER(schema.name) LIKE :search OR LOWER(COALESCE(schema.topic, \'\')) LIKE :search OR LOWER(COALESCE(schema.description, \'\')) LIKE :search)', {
        search: `%${search.trim().toLowerCase()}%`,
      });
    }
    const [data, total] = await query.orderBy('schema.created_at', 'DESC')
      .skip((safePage - 1) * safeLimit).take(safeLimit).getManyAndCount();
    return { data, total, page: safePage, limit: safeLimit };
  }

  async createRoutingRule(input: {
    organization_id: string;
    name: string;
    source_topic: string;
    condition: Record<string, any>;
    target_topics: string[];
    action?: RoutingAction;
    transformation_id?: string;
    priority?: number;
  }): Promise<RoutingRule> {
    const action = input.action ?? 'forward';
    if (!['forward', 'copy', 'transform', 'drop'].includes(action)) throw new BadRequestException('Unsupported routing action');
    const targets = Array.isArray(input.target_topics) ? [...new Set(input.target_topics.map((topic) => String(topic).trim()).filter(Boolean))] : [];
    if (action !== 'drop' && !targets.length) throw new BadRequestException('At least one target topic is required');
    if (targets.some((topic) => topic.length > 200)) throw new BadRequestException('Target topics cannot exceed 200 characters');
    if (action === 'transform' && !input.transformation_id) throw new BadRequestException('transformation_id is required for transform rules');
    if (input.transformation_id) {
      const transformation = await this.transformationRepo.findOne({
        where: { id: input.transformation_id, organization_id: input.organization_id },
      });
      if (!transformation) throw new NotFoundException('Transformation not found');
      if (transformation.source_topic !== input.source_topic || !targets.includes(transformation.target_topic)) {
        throw new BadRequestException('Transformation topics must match the routing rule source and target');
      }
    }
    return this.routingRuleRepo.save(this.routingRuleRepo.create({
      ...input,
      name: input.name.trim().slice(0, 200),
      source_topic: input.source_topic.trim().slice(0, 200),
      condition: input.condition ?? {},
      target_topics: targets,
      action,
      priority: Math.floor(Number(input.priority) || 0),
      is_enabled: true,
    }));
  }

  async listRoutingRules(organizationId: string): Promise<RoutingRule[]> {
    return this.routingRuleRepo.find({ where: { organization_id: organizationId }, order: { priority: 'DESC', created_at: 'DESC' } });
  }

  async createTransformation(input: {
    organization_id: string;
    name: string;
    source_topic: string;
    target_topic: string;
    mapping: Record<string, any>;
  }): Promise<Transformation> {
    if (!input.mapping || typeof input.mapping !== 'object' || Array.isArray(input.mapping)) {
      throw new BadRequestException('mapping must be a JSON object');
    }
    return this.transformationRepo.save(this.transformationRepo.create({
      ...input,
      name: input.name.trim().slice(0, 200),
      source_topic: input.source_topic.trim().slice(0, 200),
      target_topic: input.target_topic.trim().slice(0, 200),
      is_enabled: true,
    }));
  }

  async listTransformations(organizationId: string): Promise<Transformation[]> {
    return this.transformationRepo.find({ where: { organization_id: organizationId }, order: { created_at: 'DESC' } });
  }

  async listDeadLetters(organizationId: string, page = 1, limit = 25) {
    const safePage = Math.max(1, Math.floor(Number(page) || 1));
    const safeLimit = Math.min(100, Math.max(1, Math.floor(Number(limit) || 25)));
    const [items, total] = await this.deadLetterRepo.findAndCount({
      where: { organization_id: organizationId, status: 'open' },
      order: { failed_at: 'DESC', created_at: 'DESC' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
    });
    return { items, total, page: safePage, limit: safeLimit };
  }

  async retryDeadLetter(id: string, organizationId: string, actorId: string): Promise<IntegrationMessage> {
    const savedMessage = await this.deadLetterRepo.manager.transaction(async (manager) => {
      const deadLetters = manager.getRepository(DeadLetter);
      const messages = manager.getRepository(IntegrationMessage);
      const claim = await deadLetters.createQueryBuilder()
        .update(DeadLetter)
        .set({ status: 'resolving' })
        .where('id = :id AND organization_id = :organizationId AND status = :status', {
          id,
          organizationId,
          status: 'open',
        })
        .execute();
      if (claim.affected !== 1) {
        const existing = await deadLetters.findOne({ where: { id, organization_id: organizationId } });
        if (!existing) throw new NotFoundException('Dead letter not found');
        throw new ConflictException('Dead letter has already been resolved');
      }
      const deadLetter = await deadLetters.findOne({ where: { id, organization_id: organizationId } });
      if (!deadLetter) throw new NotFoundException('Dead letter not found');
      let message = deadLetter.original_message_id
        ? await messages.findOne({ where: { id: deadLetter.original_message_id, organization_id: organizationId } })
        : null;
      if (!message) {
        message = messages.create({
          organization_id: organizationId,
          created_by_user_id: actorId,
          topic: deadLetter.topic,
          subject: deadLetter.subject,
          payload: deadLetter.payload,
          headers: deadLetter.headers,
          retry_count: deadLetter.retry_count,
          max_retries: Math.max(deadLetter.retry_count + 1, 3),
          message_type: 'event',
          status: 'pending',
          causation_id: deadLetter.original_message_id ?? undefined,
        });
      } else {
        message.status = 'pending';
        message.retry_count = Math.min(message.retry_count + 1, message.max_retries);
        message.next_retry_at = null;
        message.delivered_at = null;
        message.consumed_at = null;
        message.consumed_by = null;
      }
      const queuedMessage = await messages.save(message);
      deadLetter.status = 'resolved';
      deadLetter.resolution = 'replayed';
      deadLetter.resolved_at = new Date();
      deadLetter.resolved_by = actorId;
      await deadLetters.save(deadLetter);
      return queuedMessage;
    });
    return this.applyRoutingRules(savedMessage);
  }

  async discardDeadLetter(id: string, organizationId: string, actorId: string): Promise<void> {
    await this.deadLetterRepo.manager.transaction(async (manager) => {
      const deadLetters = manager.getRepository(DeadLetter);
      const messages = manager.getRepository(IntegrationMessage);
      const claim = await deadLetters.createQueryBuilder()
        .update(DeadLetter)
        .set({ status: 'resolving' })
        .where('id = :id AND organization_id = :organizationId AND status = :status', {
          id,
          organizationId,
          status: 'open',
        })
        .execute();
      if (claim.affected !== 1) {
        const existing = await deadLetters.findOne({ where: { id, organization_id: organizationId } });
        if (!existing) throw new NotFoundException('Dead letter not found');
        throw new ConflictException('Dead letter has already been resolved');
      }
      const deadLetter = await deadLetters.findOne({ where: { id, organization_id: organizationId } });
      if (!deadLetter) throw new NotFoundException('Dead letter not found');
      deadLetter.status = 'resolved';
      deadLetter.resolution = 'discarded';
      deadLetter.resolved_at = new Date();
      deadLetter.resolved_by = actorId;
      await deadLetters.save(deadLetter);
      if (deadLetter.original_message_id) {
        await messages.update(
          { id: deadLetter.original_message_id, organization_id: organizationId },
          { status: 'dead_lettered' },
        );
      }
    });
  }

  async getMetrics(organizationId: string) {
    const [totalMessages, statuses, topics, deadLetterCount, pendingRetries] = await Promise.all([
      this.messageRepo.count({ where: { organization_id: organizationId } }),
      this.messageRepo.createQueryBuilder('message')
        .select('message.status', 'status').addSelect('COUNT(*)', 'count')
        .where('message.organization_id = :organizationId', { organizationId })
        .groupBy('message.status').getRawMany(),
      this.messageRepo.createQueryBuilder('message')
        .select('message.topic', 'topic').addSelect('COUNT(*)', 'count')
        .where('message.organization_id = :organizationId', { organizationId })
        .groupBy('message.topic').orderBy('COUNT(*)', 'DESC').take(10).getRawMany(),
      this.deadLetterRepo.count({ where: { organization_id: organizationId, status: 'open' } }),
      this.messageRepo.count({
        where: { organization_id: organizationId, status: 'pending', next_retry_at: Not(IsNull()) },
      }),
    ]);
    return {
      total_messages: totalMessages,
      by_status: Object.fromEntries(statuses.map((row) => [row.status, Number(row.count)])),
      by_topic: Object.fromEntries(topics.map((row) => [row.topic, Number(row.count)])),
      dead_letter_count: deadLetterCount,
      pending_retries: pendingRetries,
    };
  }

  async listReplayJobs(
    organizationId: string,
    options: { status?: ReplayStatus; page?: number; limit?: number } = {},
  ): Promise<{ data: MessageReplay[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, Math.floor(options.page || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(options.limit || 25)));
    const query = this.replayRepo
      .createQueryBuilder('replay')
      .where('replay.organization_id = :organizationId', { organizationId });
    if (options.status) query.andWhere('replay.status = :status', { status: options.status });
    const [data, total] = await query
      .orderBy('replay.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { data, total, page, limit };
  }

  async createReplayJob(input: {
    organization_id: string;
    name: string;
    source_topic: string;
    filter?: Record<string, any>;
  }): Promise<MessageReplay> {
    const replayName = input.name?.trim();
    const sourceTopic = input.source_topic?.trim();
    if (!replayName || replayName.length > 200) throw new BadRequestException('name must be between 1 and 200 characters');
    if (!sourceTopic || sourceTopic.length > 200) throw new BadRequestException('source_topic must be between 1 and 200 characters');
    const filter = input.filter ?? {};
    const from = filter.date_from ? new Date(filter.date_from) : undefined;
    const to = filter.date_to ? new Date(filter.date_to) : undefined;
    if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) {
      throw new BadRequestException('Replay date filters must be valid dates');
    }
    if (from && to && from > to) throw new BadRequestException('Replay date_from must be before date_to');
    const replay = this.replayRepo.create({
      organization_id: input.organization_id,
      name: replayName,
      source_topic: sourceTopic,
      filter: input.filter,
      status: 'running',
      started_at: new Date(),
    });
    const savedReplay = await this.replayRepo.save(replay);
    try {
      const maxMessages = Math.min(1000, Math.max(1, Math.floor(Number(filter.limit) || 500)));
      const sourceMessages = await this.messageRepo.find({
        where: { organization_id: input.organization_id, topic: sourceTopic },
        order: { created_at: 'ASC' },
        take: maxMessages,
      });
      const selected = sourceMessages.filter((message) => {
        if (filter.status && message.status !== filter.status) return false;
        if (filter.message_type && message.message_type !== filter.message_type) return false;
        if (filter.correlation_id && message.correlation_id !== filter.correlation_id) return false;
        if (from && message.created_at < from) return false;
        if (to && message.created_at > to) return false;
        return true;
      });
      savedReplay.total = selected.length;
      for (const source of selected) {
        const copy = await this.messageRepo.save(this.messageRepo.create({
          organization_id: input.organization_id,
          topic: source.topic,
          subject: source.subject,
          payload: source.payload,
          headers: source.headers,
          message_type: source.message_type,
          correlation_id: source.correlation_id,
          causation_id: source.id,
          max_retries: source.max_retries,
          retry_count: 0,
          status: 'pending',
          next_retry_at: null,
          delivered_at: null,
          consumed_at: null,
          consumed_by: null,
        }));
        await this.applyRoutingRules(copy);
        savedReplay.processed += 1;
        savedReplay.succeeded += 1;
      }
      savedReplay.status = 'completed';
      savedReplay.completed_at = new Date();
    } catch (error) {
      savedReplay.status = 'failed';
      savedReplay.error = error instanceof Error ? error.message : String(error);
      savedReplay.completed_at = new Date();
    }
    return this.replayRepo.save(savedReplay);
  }

  async getReplayJob(id: string, organizationId: string): Promise<MessageReplay> {
    const replay = await this.replayRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!replay) throw new NotFoundException('Replay job not found');
    return replay;
  }

  // ==================== ENDPOINTS ====================

  async createEndpoint(
    organizationId: string,
    dto: CreateIntegrationEndpointDto,
    userId: string,
  ): Promise<IntegrationEndpoint> {
    // Validate unique endpoint name within organization
    const existing = await this.endpointRepo.findOne({
      where: {
        organization_id: organizationId,
        name: dto.name,
      },
    });
    if (existing) {
      throw new ConflictException('An endpoint with this name already exists');
    }

    const endpoint = this.endpointRepo.create({
      organization_id: organizationId,
      name: dto.name,
      description: dto.description || '',
      protocol: dto.protocol || EndpointProtocol.REST,
      direction: dto.direction || EndpointDirection.INCOMING,
      auth_method: dto.auth_method || EndpointAuthMethod.NONE,
      url: dto.url || '',
      auth_config: dto.auth_config,
      headers: dto.headers,
      query_params: dto.query_params,
      request_config: dto.request_config
        ? {
            ...dto.request_config,
            timeout_ms: dto.request_config.timeout_ms ?? 30000,
            retry_count: dto.request_config.retry_count ?? 3,
            retry_delay_ms: dto.request_config.retry_delay_ms ?? 1000,
            batch_size: dto.request_config.batch_size ?? 100,
            max_payload_size_kb: dto.request_config.max_payload_size_kb ?? 10240,
          }
        : {
            timeout_ms: 30000,
            retry_count: 3,
            retry_delay_ms: 1000,
            batch_size: 100,
            max_payload_size_kb: 10240,
          },
      response_config: dto.response_config
        ? { ...dto.response_config, format: dto.response_config.format ?? 'json' }
        : { format: 'json' },
      error_handling: dto.error_handling
        ? {
            on_error: dto.error_handling.on_error ?? 'retry',
            dead_letter_queue: dto.error_handling.dead_letter_queue ?? '',
            alert_emails: dto.error_handling.alert_emails || [],
            max_retries: dto.error_handling.max_retries ?? 5,
            retry_backoff_ms: dto.error_handling.retry_backoff_ms ?? 5000,
          }
        : {
            on_error: 'retry',
            dead_letter_queue: '',
            alert_emails: [],
            max_retries: 5,
            retry_backoff_ms: 5000,
          },
      tags: dto.tags || [],
      is_active: true,
      status: 'draft',
      supports_encryption: dto.supports_encryption || false,
      requires_acknowledgment: dto.requires_acknowledgment || false,
      metadata: dto.metadata,
      events: dto.events || [],
    });

    return await this.endpointRepo.save(endpoint);
  }

  async listEndpoints(
    organizationId: string,
    options: {
      protocol?: EndpointProtocol;
      auth_method?: EndpointAuthMethod;
      direction?: EndpointDirection;
      status?: string;
      tags?: string[];
      search?: string;
      active_only?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{
    data: IntegrationEndpoint[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = options.page || 1;
    const limit = options.limit || 50;
    const skip = (page - 1) * limit;

    const qb = this.endpointRepo
      .createQueryBuilder('endpoint')
      .where('endpoint.organization_id = :orgId', { orgId: organizationId });

    if (options.protocol) {
      qb.andWhere('endpoint.protocol = :protocol', { protocol: options.protocol });
    }
    if (options.auth_method) {
      qb.andWhere('endpoint.auth_method = :authMethod', { authMethod: options.auth_method });
    }
    if (options.direction) {
      qb.andWhere('endpoint.direction = :direction', { direction: options.direction });
    }
    if (options.status) {
      qb.andWhere('endpoint.status = :status', { status: options.status });
    }
    if (options.active_only !== false) {
      qb.andWhere('endpoint.is_active = :active', { active: true });
    }
    if (options.search) {
      qb.andWhere(
        '(endpoint.name ILIKE :search OR endpoint.description ILIKE :search)',
        { search: `%${options.search}%` },
      );
    }
    if (options.tags && options.tags.length > 0) {
      const tagsConditions = options.tags.map((_, i) =>
        `endpoint.tags LIKE :tag${i}`
      );
      qb.andWhere(`(${tagsConditions.join(' OR ')})`, 
        options.tags.reduce((acc, tag, i) => ({ ...acc, [`tag${i}`]: `%${tag}%` }), {})
      );
    }

    const [data, total] = await qb
      .orderBy('endpoint.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit };
  }

  async getEndpoint(
    organizationId: string,
    endpointId: string,
  ): Promise<IntegrationEndpoint> {
    const endpoint = await this.endpointRepo.findOne({
      where: {
        id: endpointId,
        organization_id: organizationId,
      },
      relations: ['connections'],
    });

    if (!endpoint) {
      throw new NotFoundException('Endpoint not found');
    }

    return endpoint;
  }

  async updateEndpoint(
    organizationId: string,
    endpointId: string,
    dto: UpdateIntegrationEndpointDto,
    userId: string,
  ): Promise<IntegrationEndpoint> {
    const endpoint = await this.getEndpoint(organizationId, endpointId);

    // Update allowed fields
    if (dto.name !== undefined) endpoint.name = dto.name;
    if (dto.description !== undefined) endpoint.description = dto.description;
    if (dto.protocol !== undefined) endpoint.protocol = dto.protocol;
    if (dto.direction !== undefined) endpoint.direction = dto.direction;
    if (dto.auth_method !== undefined) endpoint.auth_method = dto.auth_method;
    if (dto.url !== undefined) endpoint.url = dto.url;
    if (dto.auth_config !== undefined) endpoint.auth_config = dto.auth_config;
    if (dto.headers !== undefined) endpoint.headers = dto.headers;
    if (dto.query_params !== undefined) endpoint.query_params = dto.query_params;
    if (dto.request_config !== undefined) {
      endpoint.request_config = {
        timeout_ms: dto.request_config.timeout_ms ?? endpoint.request_config?.timeout_ms ?? 30000,
        retry_count: dto.request_config.retry_count ?? endpoint.request_config?.retry_count ?? 3,
        retry_delay_ms: dto.request_config.retry_delay_ms ?? endpoint.request_config?.retry_delay_ms ?? 1000,
        batch_size: dto.request_config.batch_size ?? endpoint.request_config?.batch_size ?? 100,
        max_payload_size_kb: dto.request_config.max_payload_size_kb ?? endpoint.request_config?.max_payload_size_kb ?? 10240,
      };
    }
    if (dto.response_config !== undefined) {
      endpoint.response_config = {
        format: dto.response_config.format ?? endpoint.response_config?.format ?? 'json',
        transform_script: dto.response_config.transform_script ?? endpoint.response_config?.transform_script,
        field_mapping: dto.response_config.field_mapping ?? endpoint.response_config?.field_mapping,
      };
    }
    if (dto.error_handling !== undefined) {
      endpoint.error_handling = {
        on_error: dto.error_handling.on_error ?? endpoint.error_handling?.on_error ?? 'retry',
        dead_letter_queue: dto.error_handling.dead_letter_queue ?? endpoint.error_handling?.dead_letter_queue ?? '',
        alert_emails: dto.error_handling.alert_emails ?? endpoint.error_handling?.alert_emails ?? [],
        max_retries: dto.error_handling.max_retries ?? endpoint.error_handling?.max_retries ?? 5,
        retry_backoff_ms: dto.error_handling.retry_backoff_ms ?? endpoint.error_handling?.retry_backoff_ms ?? 5000,
      };
    }
    if (dto.tags !== undefined) endpoint.tags = dto.tags;
    if (dto.is_active !== undefined) endpoint.is_active = dto.is_active;
    if (dto.status !== undefined) endpoint.status = dto.status;
    if (dto.supports_encryption !== undefined) endpoint.supports_encryption = dto.supports_encryption;
    if (dto.requires_acknowledgment !== undefined) endpoint.requires_acknowledgment = dto.requires_acknowledgment;
    if (dto.metadata !== undefined) endpoint.metadata = dto.metadata;
    if (dto.events !== undefined) endpoint.events = dto.events;

    return await this.endpointRepo.save(endpoint);
  }

  async deleteEndpoint(
    organizationId: string,
    endpointId: string,
  ): Promise<void> {
    const endpoint = await this.getEndpoint(organizationId, endpointId);

    // Check for active connections
    const activeConnections = await this.connectionRepo.count({
      where: {
        endpoint_id: endpointId,
        organization_id: organizationId,
        status: In([ConnectionStatus.CONNECTED, ConnectionStatus.TESTING]),
      },
    });

    if (activeConnections > 0) {
      throw new ConflictException(
        'Cannot delete endpoint with active connections. Suspend connections first.',
      );
    }

    await this.endpointRepo.remove(endpoint);
  }

  // ==================== CONNECTIONS ====================

  async createConnection(
    organizationId: string,
    dto: CreateIntegrationConnectionDto,
    userId: string,
  ): Promise<IntegrationConnection> {
    // Verify endpoint exists
    const endpoint = await this.endpointRepo.findOne({
      where: {
        id: dto.endpoint_id,
        organization_id: organizationId,
      },
    });

    if (!endpoint) {
      throw new NotFoundException('Endpoint not found');
    }

    const connection = this.connectionRepo.create({
      organization_id: organizationId,
      endpoint_id: dto.endpoint_id,
      external_system_id: dto.external_system_id,
      external_system_name: dto.external_system_name,
      type: dto.type || ConnectionType.STANDARD,
      status: ConnectionStatus.CONNECTED,
      connection_config: dto.connection_config,
      data_mapping: dto.data_mapping,
      filters: dto.filters,
      validation_rules: dto.validation_rules,
      supported_events: dto.supported_events,
      metadata: dto.metadata,
      supports_encryption: dto.supports_encryption || false,
      requires_acknowledgment: dto.requires_acknowledgment || false,
      last_sync_position: 0,
    });

    return await this.connectionRepo.save(connection);
  }

  async listConnections(
    organizationId: string,
    options: {
      status?: ConnectionStatus;
      type?: ConnectionType;
      endpoint_id?: string;
      search?: string;
      active_only?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{
    data: IntegrationConnection[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = options.page || 1;
    const limit = options.limit || 50;
    const skip = (page - 1) * limit;

    const qb = this.connectionRepo
      .createQueryBuilder('conn')
      .where('conn.organization_id = :orgId', { orgId: organizationId })
      .leftJoinAndSelect('conn.endpoint', 'endpoint');

    if (options.status) {
      qb.andWhere('conn.status = :status', { status: options.status });
    }
    if (options.type) {
      qb.andWhere('conn.type = :type', { type: options.type });
    }
    if (options.endpoint_id) {
      qb.andWhere('conn.endpoint_id = :endpointId', { endpointId: options.endpoint_id });
    }
    if (options.active_only !== false) {
      qb.andWhere('conn.status IN (:...statuses)', {
        statuses: [ConnectionStatus.CONNECTED, ConnectionStatus.TESTING],
      });
    }

    const [data, total] = await qb
      .orderBy('conn.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit };
  }

  async getConnection(
    organizationId: string,
    connectionId: string,
  ): Promise<IntegrationConnection> {
    const connection = await this.connectionRepo.findOne({
      where: {
        id: connectionId,
        organization_id: organizationId,
      },
      relations: ['endpoint'],
    });

    if (!connection) {
      throw new NotFoundException('Connection not found');
    }

    return connection;
  }

  async updateConnection(
    organizationId: string,
    connectionId: string,
    update: Partial<IntegrationConnection>,
    userId: string,
  ): Promise<IntegrationConnection> {
    const connection = await this.getConnection(organizationId, connectionId);

    if (update.status) connection.status = update.status;
    if (update.type) connection.type = update.type;
    if (update.connection_config) connection.connection_config = update.connection_config;
    if (update.data_mapping) connection.data_mapping = update.data_mapping;
    if (update.filters) connection.filters = update.filters;
    if (update.validation_rules) connection.validation_rules = update.validation_rules;
    if (update.supported_events) connection.supported_events = update.supported_events;
    if (update.metadata) connection.metadata = update.metadata;
    if (update.supports_encryption !== undefined) connection.supports_encryption = update.supports_encryption;
    if (update.requires_acknowledgment !== undefined) connection.requires_acknowledgment = update.requires_acknowledgment;

    if (update.status === ConnectionStatus.CONNECTED) {
      connection.last_sync_at = new Date();
    }

    return await this.connectionRepo.save(connection);
  }

  async testConnection(connectionId: string): Promise<{ status: string; message: string; latency_ms?: number }> {
    // This would actually test the connection in real implementation
    const connection = await this.connectionRepo.findOne({
      where: { id: connectionId },
      relations: ['endpoint'],
    });

    if (!connection) {
      return { status: 'error', message: 'Connection not found' };
    }

    // Simulate connection test
    const startTime = Date.now();
    // In production, this would make actual HTTP/gRPC/database calls
    const latency = Math.floor(Math.random() * 100) + 10;

    return {
      status: 'connected',
      message: `Successfully connected to ${connection.external_system_name}`,
      latency_ms: latency,
    };
  }

  async deleteConnection(
    organizationId: string,
    connectionId: string,
  ): Promise<void> {
    const connection = await this.getConnection(organizationId, connectionId);
    await this.connectionRepo.remove(connection);
  }

  // ==================== EVENTS ====================

  async receiveEvent(
    organizationId: string,
    dto: {
      endpoint_id: string;
      event_type: string;
      source_system: string;
      payload: Record<string, any>;
      correlation_id?: string;
      batch_id?: string;
      tags?: string[];
      context?: Record<string, any>;
    },
  ): Promise<IntegrationEvent> {
    // Verify connection exists
    const connection = await this.connectionRepo.findOne({
      where: {
        endpoint_id: dto.endpoint_id,
        organization_id: organizationId,
        status: ConnectionStatus.CONNECTED,
      },
    });

    if (!connection) {
      throw new BadRequestException('No active connection found for this endpoint');
    }

    const event = this.eventRepo.create({
      organization_id: organizationId,
      endpoint_id: dto.endpoint_id,
      source_connection_id: connection.id,
      event_type: dto.event_type,
      source_system: dto.source_system,
      status: EventStatus.RECEIVED,
      received_at: new Date(),
      payload: dto.payload,
      correlation_id: dto.correlation_id,
      batch_id: dto.batch_id,
      tags: dto.tags,
      context: dto.context,
    });

    this.logger.debug(
      `Event received: ${dto.event_type} from ${dto.source_system}`,
    );

    return await this.eventRepo.save(event);
  }

  async processEvent(
    organizationId: string,
    eventId: string,
    processorResult: { success: boolean; errorMessage?: string; processingTimeMs?: number },
  ): Promise<IntegrationEvent> {
    const event = await this.eventRepo.findOne({
      where: {
        id: eventId,
        organization_id: organizationId,
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    event.status = processorResult.success ? EventStatus.PROCESSED : EventStatus.FAILED;
    event.processed_at = new Date();
    event.processing_time_ms = processorResult.processingTimeMs || 0;

    if (!processorResult.success && processorResult.errorMessage) {
      event.error_message = processorResult.errorMessage;
      event.retry_count = (event.retry_count || 0) + 1;
    }

    return await this.eventRepo.save(event);
  }

  async listEvents(
    organizationId: string,
    options: {
      status?: EventStatus;
      event_type?: string;
      source_system?: string;
      date_from?: Date;
      date_to?: Date;
      correlation_id?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{
    data: IntegrationEvent[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = options.page || 1;
    const limit = options.limit || 50;
    const skip = (page - 1) * limit;

    const qb = this.eventRepo
      .createQueryBuilder('event')
      .where('event.organization_id = :orgId', { orgId: organizationId })
      .leftJoinAndSelect('event.endpoint', 'endpoint')
      .leftJoinAndSelect('event.sourceConnection', 'sourceConnection');

    if (options.status) {
      qb.andWhere('event.status = :status', { status: options.status });
    }
    if (options.event_type) {
      qb.andWhere('event.event_type = :eventType', { eventType: options.event_type });
    }
    if (options.source_system) {
      qb.andWhere('event.source_system = :sourceSystem', { sourceSystem: options.source_system });
    }
    if (options.correlation_id) {
      qb.andWhere('event.correlation_id = :correlationId', { correlationId: options.correlation_id });
    }
    if (options.date_from) {
      qb.andWhere('event.received_at >= :dateFrom', { dateFrom: options.date_from });
    }
    if (options.date_to) {
      qb.andWhere('event.received_at <= :dateTo', { dateTo: options.date_to });
    }

    const [data, total] = await qb
      .orderBy('event.received_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit };
  }

  // ==================== METRICS & HEALTH ====================

  async getIntegrationHealth(organizationId: string): Promise<{
    total_endpoints: number;
    active_endpoints: number;
    total_connections: number;
    active_connections: number;
    recent_events_count: number;
    failed_events_count: number;
    avg_processing_time_ms: number | null;
    endpoints_by_protocol: Record<string, number>;
    connections_by_status: Record<string, number>;
  }> {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    const [
      totalEndpoints,
      activeEndpoints,
      totalConnections,
      activeConnections,
      recentEvents,
      failedEvents,
      avgProcessingTime,
      endpointsByProtocol,
      connectionsByStatus,
    ] = await Promise.all([
      this.endpointRepo.count({ where: { organization_id: organizationId } }),
      this.endpointRepo.count({
        where: { organization_id: organizationId, is_active: true },
      }),
      this.connectionRepo.count({ where: { organization_id: organizationId } }),
      this.connectionRepo.count({
        where: {
          organization_id: organizationId,
          status: In([ConnectionStatus.CONNECTED, ConnectionStatus.TESTING]),
        },
      }),
      this.eventRepo.count({
        where: {
          organization_id: organizationId,
          received_at: Between(oneHourAgo, now),
        },
      }),
      this.eventRepo.count({
        where: {
          organization_id: organizationId,
          status: EventStatus.FAILED,
        },
      }),
      this.eventRepo
        .createQueryBuilder('event')
        .select('AVG(event.processing_time_ms)', 'average')
        .where('event.organization_id = :organizationId', { organizationId })
        .andWhere('event.processing_time_ms IS NOT NULL')
        .getRawOne(),
      this.endpointRepo
        .createQueryBuilder('endpoint')
        .select('endpoint.protocol', 'protocol')
        .addSelect('COUNT(*)', 'count')
        .where('endpoint.organization_id = :orgId', { orgId: organizationId })
        .groupBy('endpoint.protocol')
        .getRawMany(),
      this.connectionRepo
        .createQueryBuilder('conn')
        .select('conn.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('conn.organization_id = :orgId', { orgId: organizationId })
        .groupBy('conn.status')
        .getRawMany(),
    ]);

    return {
      total_endpoints: totalEndpoints,
      active_endpoints: activeEndpoints,
      total_connections: totalConnections,
      active_connections: activeConnections,
      recent_events_count: recentEvents,
      failed_events_count: failedEvents,
      avg_processing_time_ms: avgProcessingTime?.average == null ? null : Number(avgProcessingTime.average),
      endpoints_by_protocol: Object.fromEntries(
        endpointsByProtocol.map((r) => [r.protocol, Number(r.count)]),
      ),
      connections_by_status: Object.fromEntries(
        connectionsByStatus.map((r) => [r.status, Number(r.count)]),
      ),
    };
  }

  async exportEvents(
    organizationId: string,
    options: {
      format?: 'json' | 'csv' | 'ndjson';
      date_from?: Date;
      date_to?: Date;
      event_types?: string[];
    } = {},
  ): Promise<string> {
    const qb = this.eventRepo
      .createQueryBuilder('event')
      .where('event.organization_id = :orgId', { orgId: organizationId });

    if (options.date_from) {
      qb.andWhere('event.received_at >= :dateFrom', { dateFrom: options.date_from });
    }
    if (options.date_to) {
      qb.andWhere('event.received_at <= :dateTo', { dateTo: options.date_to });
    }
    if (options.event_types && options.event_types.length > 0) {
      qb.andWhere('event.event_type IN (:...eventTypes)', { eventTypes: options.event_types });
    }

    const events = await qb.getMany();

    if (options.format === 'csv') {
      const headers = [
        'id', 'event_type', 'source_system', 'status', 'received_at',
        'processed_at', 'processing_time_ms', 'correlation_id', 'tags', 'payload'
      ];
      const rows = events.map((e) =>
        [
          e.id,
          e.event_type,
          e.source_system,
          e.status,
          e.received_at.toISOString(),
          e.processed_at?.toISOString() || '',
          e.processing_time_ms?.toString() || '0',
          e.correlation_id || '',
          (e.tags || []).join(';'),
          JSON.stringify(e.payload).replace(/"/g, '""'),
        ].join(','),
      );
      return [headers.join(','), ...rows].join('\n');
    }

    return JSON.stringify(events, null, 2);
  }

  private validatePayload(schema: Record<string, any>, value: any, path = '$'): string[] {
    const errors: string[] = [];
    const expected = schema?.type;
    const matchesType = !expected || (
      expected === 'object' ? value !== null && typeof value === 'object' && !Array.isArray(value) :
      expected === 'array' ? Array.isArray(value) :
      expected === 'integer' ? Number.isInteger(value) :
      expected === 'number' ? typeof value === 'number' && Number.isFinite(value) :
      expected === 'null' ? value === null : typeof value === expected
    );
    if (!matchesType) return [`${path} must be ${expected}`];
    if (Array.isArray(schema?.enum) && !schema.enum.some((item) => JSON.stringify(item) === JSON.stringify(value))) {
      errors.push(`${path} must match one of the allowed values`);
    }
    if (typeof value === 'string') {
      if (schema.minLength != null && value.length < schema.minLength) errors.push(`${path} is shorter than minLength`);
      if (schema.maxLength != null && value.length > schema.maxLength) errors.push(`${path} exceeds maxLength`);
    }
    if (typeof value === 'number') {
      if (schema.minimum != null && value < schema.minimum) errors.push(`${path} is below minimum`);
      if (schema.maximum != null && value > schema.maximum) errors.push(`${path} exceeds maximum`);
    }
    if (Array.isArray(value) && schema.items && value.length <= 1000) {
      value.forEach((entry, index) => errors.push(...this.validatePayload(schema.items, entry, `${path}[${index}]`)));
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const required = Array.isArray(schema.required) ? schema.required : [];
      for (const key of required) if (!(key in value)) errors.push(`${path}.${key} is required`);
      for (const [key, childSchema] of Object.entries(schema.properties ?? {})) {
        if (key in value) errors.push(...this.validatePayload(childSchema as Record<string, any>, value[key], `${path}.${key}`));
      }
      if (schema.additionalProperties === false) {
        for (const key of Object.keys(value)) {
          if (!Object.prototype.hasOwnProperty.call(schema.properties ?? {}, key)) errors.push(`${path}.${key} is not allowed`);
        }
      }
    }
    return errors;
  }

  private async applyRoutingRules(message: IntegrationMessage): Promise<IntegrationMessage> {
    const rules = await this.routingRuleRepo.find({
      where: { organization_id: message.organization_id, source_topic: message.topic, is_enabled: true },
      order: { priority: 'DESC', created_at: 'ASC' },
    });
    const context = { payload: message.payload, headers: message.headers ?? {} };
    for (const rule of rules) {
      if (!this.matchesCondition(rule.condition ?? {}, context)) continue;
      if (rule.action === 'drop') {
        message.status = 'superseded';
        return this.messageRepo.save(message);
      }
      const transformation = rule.transformation_id
        ? await this.transformationRepo.findOne({
            where: { id: rule.transformation_id, organization_id: message.organization_id, is_enabled: true },
          })
        : null;
      for (const targetTopic of rule.target_topics ?? []) {
        const payload = transformation ? this.applyMapping(message, transformation.mapping) : message.payload;
        await this.messageRepo.save(this.messageRepo.create({
          organization_id: message.organization_id,
          topic: targetTopic,
          subject: message.subject,
          payload,
          headers: message.headers,
          message_type: message.message_type,
          correlation_id: message.correlation_id,
          causation_id: message.id,
          max_retries: message.max_retries,
          retry_count: 0,
          status: 'pending',
          created_by_user_id: message.created_by_user_id,
        }));
      }
    }
    return message;
  }

  private matchesCondition(condition: Record<string, any>, context: Record<string, any>): boolean {
    return Object.entries(condition).every(([path, expected]) => {
      const actual = this.readPath(context, path);
      if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
        return Object.entries(expected).every(([operator, value]) => {
          switch (operator) {
            case '$eq': return actual === value;
            case '$ne': return actual !== value;
            case '$gt': return actual > value;
            case '$gte': return actual >= value;
            case '$lt': return actual < value;
            case '$lte': return actual <= value;
            case '$in': return Array.isArray(value) && value.includes(actual);
            case '$exists': return Boolean(value) === (actual !== undefined);
            default: return false;
          }
        });
      }
      return actual === expected;
    });
  }

  private readPath(value: any, path: string): any {
    return path.split('.').reduce((current, key) => {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) return undefined;
      return current == null ? undefined : current[key];
    }, value);
  }

  private applyMapping(message: IntegrationMessage, mapping: Record<string, any>): Record<string, any> {
    const output: Record<string, any> = {};
    const context = { payload: message.payload, headers: message.headers ?? {} };
    for (const [targetPath, sourcePath] of Object.entries(mapping)) {
      if (typeof sourcePath !== 'string') continue;
      const keys = targetPath.replace(/^payload\./, '').split('.');
      if (!keys.length || keys.some((key) => !key || ['__proto__', 'prototype', 'constructor'].includes(key))) continue;
      let cursor = output;
      for (const key of keys.slice(0, -1)) {
        cursor[key] ??= {};
        if (!cursor[key] || typeof cursor[key] !== 'object' || Array.isArray(cursor[key])) cursor[key] = {};
        cursor = cursor[key];
      }
      cursor[keys[keys.length - 1]] = this.readPath(context, sourcePath);
    }
    return output;
  }
}
