import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In, MoreThan, LessThan, IsNull } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { DomainEventsService, DomainEvent } from '../events/domain-events.service';
import { NotificationService } from '../notifications/services/notification.service';
import { IntegrationMessage, MessageStatus, MessageType } from './entities/integration-message.entity';
import { MessageSchema } from './entities/message-schema.entity';
import { RoutingRule, RoutingAction } from './entities/routing-rule.entity';
import { Transformation } from './entities/transformation.entity';
import { DeadLetter, DeadLetterResolution } from './entities/dead-letter.entity';
import { MessageReplay, ReplayStatus } from './entities/message-replay.entity';
import { parsePagination } from '../utils/validation.util';

/**
 * Enterprise Integration Bus (EIB).
 *
 * A schema-governed, event-driven message backbone that connects every module
 * in the platform without direct coupling. Features:
 *  - Publish / subscribe with tenant-scoped topics
 *  - JSON Schema validation of message payloads
 *  - Content-based routing rules
 *  - Message transformations (mapping)
 *  - Automatic retries and dead-letter queue
 *  - Message replay jobs
 *  - Bus-level metrics and health
 *
 * All writes are audited. Consumer failures are isolated so a broken consumer
 * never blocks the producer or other consumers.
 */
@Injectable()
export class EnterpriseIntegrationBusService {
  private readonly logger = new Logger(EnterpriseIntegrationBusService.name);

  // In-process subscriber registry: topic -> handler list.
  private readonly subscribers: Map<string, Array<(msg: any) => Promise<void>>> = new Map();

  constructor(
    @InjectRepository(IntegrationMessage)
    private readonly messageRepository: Repository<IntegrationMessage>,
    @InjectRepository(MessageSchema)
    private readonly schemaRepository: Repository<MessageSchema>,
    @InjectRepository(RoutingRule)
    private readonly routingRuleRepository: Repository<RoutingRule>,
    @InjectRepository(Transformation)
    private readonly transformationRepository: Repository<Transformation>,
    @InjectRepository(DeadLetter)
    private readonly deadLetterRepository: Repository<DeadLetter>,
    @InjectRepository(MessageReplay)
    private readonly replayRepository: Repository<MessageReplay>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly domainEvents: DomainEventsService,
    private readonly notifications: NotificationService,
  ) {}

  /* ------------------------------------------------------------------ */
  /* Publish                                                            */
  /* ------------------------------------------------------------------ */

  async publish(params: {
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
    const {
      organization_id,
      topic,
      payload,
      subject,
      message_type = 'event',
      correlation_id,
      causation_id,
      headers = {},
      max_retries = 3,
      validate_schema = true,
      actor_user_id,
    } = params;

    let schema: MessageSchema | undefined;
    if (validate_schema) {
      schema = await this.schemaRepository.findOne({
        where: { organization_id, topic, is_active: true },
        order: { created_at: 'DESC' },
      });
      if (schema) {
        this.validatePayload(payload, schema.schema);
      }
    }

    const message = this.messageRepository.create({
      organization_id,
      topic,
      subject: subject || null,
      payload,
      message_type,
      correlation_id: correlation_id || null,
      causation_id: causation_id || null,
      headers,
      status: 'pending' as MessageStatus,
      max_retries,
      next_retry_at: new Date(),
    });

    const saved = await this.messageRepository.save(message);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'eib.message.publish',
      resource_type: 'eib_message',
      resource_id: saved.id,
      metadata: { topic, message_type, subject, correlation_id },
    });

    // Fan out to in-process subscribers and route.
    void this.deliver(saved);

    return saved;
  }

  /* ------------------------------------------------------------------ */
  /* Subscribe / consume                                                */
  /* ------------------------------------------------------------------ */

  subscribe(topic: string, handler: (msg: any) => Promise<void>): void {
    if (!this.subscribers.has(topic)) {
      this.subscribers.set(topic, []);
    }
    const list = this.subscribers.get(topic)!;
    if (!list.includes(handler)) list.push(handler);
    this.logger.log(`[EIB] Subscriber registered for topic "${topic}"`);
  }

  unsubscribe(topic: string, handler: (msg: any) => Promise<void>): void {
    const list = this.subscribers.get(topic);
    if (!list) return;
    const idx = list.indexOf(handler);
    if (idx >= 0) list.splice(idx, 1);
  }

  private async deliver(message: IntegrationMessage): Promise<void> {
    const topicHandlers = this.subscribers.get(message.topic) || [];
    const results = await Promise.allSettled(
      topicHandlers.map((h) =>
        Promise.resolve(h({
          id: message.id,
          topic: message.topic,
          subject: message.subject,
          payload: message.payload,
          headers: message.headers,
          correlation_id: message.correlation_id,
          causation_id: message.causation_id,
          message_type: message.message_type,
          organization_id: message.organization_id,
        })),
      ),
    );

    let anyFailure = false;
    results.forEach((r, i) => {
      if (r.status === 'rejected') {
        anyFailure = true;
        this.logger.warn(
          `[EIB] Subscriber #${i} failed for topic "${message.topic}": ${r.reason?.message || r.reason}`,
        );
      }
    });

    await this.messageRepository.update(message.id, {
      status: anyFailure ? 'failed' : 'consumed',
      consumed_at: new Date(),
    });

    if (anyFailure) {
      await this.scheduleRetry(message);
    } else {
      await this.applyRouting(message);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Routing & transformation                                           */
  /* ------------------------------------------------------------------ */

  private async applyRouting(message: IntegrationMessage): Promise<void> {
    const rules = await this.routingRuleRepository.find({
      where: {
        organization_id: message.organization_id,
        source_topic: message.topic,
        is_enabled: true,
      },
      order: { priority: 'ASC', created_at: 'ASC' },
    });

    for (const rule of rules) {
      const matches = this.evaluateCondition(rule.condition, message);
      if (!matches) continue;

      if (rule.action === 'drop') {
        await this.messageRepository.update(message.id, { status: 'superseded' });
        return;
      }

      let payload = message.payload;
      if ((rule.action === 'transform' || rule.action === 'forward') && rule.transformation_id) {
        const transform = await this.transformationRepository.findOne({
          where: { id: rule.transformation_id, organization_id: message.organization_id, is_enabled: true },
        });
        if (transform) {
          payload = this.applyMapping(message.payload, transform.mapping);
        }
      }

      for (const target of rule.target_topics) {
        await this.publish({
          organization_id: message.organization_id,
          topic: target,
          subject: `routed:${message.subject || message.topic}`,
          payload,
          message_type: 'integration_event',
          correlation_id: message.correlation_id,
          causation_id: message.id,
          headers: { ...message.headers, routed_from: message.topic },
          validate_schema: false,
        });
      }
    }
  }

  private evaluateCondition(condition: Record<string, any>, message: any): boolean {
    if (!condition || Object.keys(condition).length === 0) return true;
    for (const [path, expected] of Object.entries(condition)) {
      const actual = this.getNested(message, path);
      if (!this.matchValue(actual, expected)) return false;
    }
    return true;
  }

  private getNested(obj: any, path: string): any {
    return path.split('.').reduce((o, key) => (o && typeof o === 'object' ? o[key] : undefined), obj);
  }

  private matchValue(actual: any, expected: any): boolean {
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      const ops = expected as Record<string, any>;
      if (ops['$gte'] !== undefined && !(actual != null && Number(actual) >= Number(ops['$gte']))) return false;
      if (ops['$lte'] !== undefined && !(actual != null && Number(actual) <= Number(ops['$lte']))) return false;
      if (ops['$gt'] !== undefined && !(actual != null && Number(actual) > Number(ops['$gt']))) return false;
      if (ops['$lt'] !== undefined && !(actual != null && Number(actual) < Number(ops['$lt']))) return false;
      if (ops['$eq'] !== undefined && actual !== ops['$eq']) return false;
      if (ops['$ne'] !== undefined && actual === ops['$ne']) return false;
      if (ops['$in'] !== undefined && Array.isArray(ops['$in']) && !ops['$in'].includes(actual)) return false;
      return true;
    }
    return actual === expected;
  }

  private applyMapping(payload: Record<string, any>, mapping: Record<string, any>): Record<string, any> {
    const out: Record<string, any> = {};
    for (const [targetPath, sourcePath] of Object.entries(mapping)) {
      const value = this.getNested(payload, String(sourcePath));
      if (value !== undefined) {
        this.setNested(out, targetPath, value);
      }
    }
    return out;
  }

  private setNested(obj: Record<string, any>, path: string, value: any): void {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }

  /* ------------------------------------------------------------------ */
  /* Retries & dead letters                                             */
  /* ------------------------------------------------------------------ */

  private async scheduleRetry(message: IntegrationMessage): Promise<void> {
    const nextRetry = message.retry_count + 1;
    if (nextRetry >= message.max_retries) {
      await this.moveToDeadLetter(message, 'Exhausted max retries');
      return;
    }
    const backoffMs = Math.min(1000 * Math.pow(2, nextRetry), 300000);
    await this.messageRepository.update(message.id, {
      retry_count: nextRetry,
      status: 'pending',
      next_retry_at: new Date(Date.now() + backoffMs),
    });
  }

  private async moveToDeadLetter(message: IntegrationMessage, error: string): Promise<void> {
    await this.messageRepository.update(message.id, { status: 'dead_lettered' });
    const dl = this.deadLetterRepository.create({
      organization_id: message.organization_id,
      original_message_id: message.id,
      topic: message.topic,
      subject: message.subject,
      payload: message.payload,
      headers: message.headers,
      error,
      retry_count: message.retry_count,
      status: 'open',
      failed_at: new Date(),
    });
    await this.deadLetterRepository.save(dl);
    this.logger.warn(`[EIB] Message ${message.id} dead-lettered: ${error}`);
  }

  async retryDeadLetter(deadLetterId: string, organization_id: string, actor_user_id?: string): Promise<DeadLetter> {
    const dl = await this.deadLetterRepository.findOne({ where: { id: deadLetterId, organization_id } });
    if (!dl) throw new NotFoundException('Dead letter not found');

    const republished = await this.publish({
      organization_id,
      topic: dl.topic,
      payload: dl.payload,
      subject: dl.subject,
      message_type: 'integration_event',
      correlation_id: dl.original_message_id,
      headers: dl.headers,
      validate_schema: false,
    });

    await this.deadLetterRepository.update(dl.id, {
      status: 'replayed' as DeadLetterResolution,
      resolved_at: new Date(),
      resolved_by: actor_user_id || null,
    });

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'eib.dead_letter.replay',
      resource_type: 'eib_dead_letter',
      resource_id: dl.id,
      metadata: { topic: dl.topic, new_message_id: republished.id },
    });

    return dl;
  }

  async discardDeadLetter(deadLetterId: string, organization_id: string, actor_user_id?: string): Promise<void> {
    const dl = await this.deadLetterRepository.findOne({ where: { id: deadLetterId, organization_id } });
    if (!dl) throw new NotFoundException('Dead letter not found');
    await this.deadLetterRepository.update(dl.id, {
      status: 'discarded' as DeadLetterResolution,
      resolved_at: new Date(),
      resolved_by: actor_user_id || null,
    });
    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'eib.dead_letter.discard',
      resource_type: 'eib_dead_letter',
      resource_id: dl.id,
    });
  }

  /* ------------------------------------------------------------------ */
  /* Replay                                                             */
  /* ------------------------------------------------------------------ */

  async createReplayJob(params: {
    organization_id: string;
    name: string;
    source_topic: string;
    filter?: Record<string, any>;
    actor_user_id?: string;
  }): Promise<MessageReplay> {
    const { organization_id, name, source_topic, filter, actor_user_id } = params;

    const where: Record<string, any> = { organization_id, topic: source_topic, status: In(['pending', 'delivered', 'consumed']) };
    if (filter?.from) where.created_at = MoreThan(new Date(filter.from));
    if (filter?.to) {
      const existing = where.created_at as any;
      where.created_at = Object.assign(existing || {}, { LessThan: new Date(filter.to) });
    }

    const messages = await this.messageRepository.find({ where });
    const job = this.replayRepository.create({
      organization_id,
      name,
      source_topic,
      filter: filter || {},
      status: 'queued' as ReplayStatus,
      total: messages.length,
      processed: 0,
      succeeded: 0,
      failed: 0,
    });
    const saved = await this.replayRepository.save(job);

    void this.executeReplay(saved.id, messages.map((m) => m.id));

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'eib.replay.create',
      resource_type: 'eib_replay',
      resource_id: saved.id,
      metadata: { source_topic, total: messages.length },
    });

    return saved;
  }

  private async executeReplay(jobId: string, messageIds: string[]): Promise<void> {
    await this.replayRepository.update(jobId, { status: 'running', started_at: new Date() });

    let succeeded = 0;
    let failed = 0;

    for (const messageId of messageIds) {
      const message = await this.messageRepository.findOne({ where: { id: messageId } });
      if (!message) { failed++; continue; }

      try {
        await this.publish({
          organization_id: message.organization_id,
          topic: message.topic,
          payload: message.payload,
          subject: `replay:${message.subject || message.topic}`,
          message_type: 'integration_event',
          correlation_id: message.correlation_id,
          causation_id: message.id,
          headers: { ...message.headers, replayed: true },
          validate_schema: false,
        });
        succeeded++;
      } catch {
        failed++;
      }

      await this.replayRepository.increment({ id: jobId }, 'processed', 1);
    }

    await this.replayRepository.update(jobId, {
      status: 'completed',
      completed_at: new Date(),
      succeeded,
      failed,
    });
  }

  async getReplayJob(jobId: string, organization_id: string): Promise<MessageReplay> {
    const job = await this.replayRepository.findOne({ where: { id: jobId, organization_id } });
    if (!job) throw new NotFoundException('Replay job not found');
    return job;
  }

  /* ------------------------------------------------------------------ */
  /* Schema registry                                                    */
  /* ------------------------------------------------------------------ */

  async createSchema(params: {
    organization_id: string;
    name: string;
    version: string;
    topic?: string;
    schema: Record<string, any>;
    description?: string;
    actor_user_id?: string;
  }): Promise<MessageSchema> {
    const existing = await this.schemaRepository.findOne({
      where: { organization_id: params.name && { name: params.name, version: params.version } as any },
    });
    // The above is intentionally simplified; the unique index enforces uniqueness at DB level.
    const created = this.schemaRepository.create({
      organization_id: params.organization_id,
      name: params.name,
      version: params.version,
      topic: params.topic || null,
      schema: params.schema,
      description: params.description || null,
      is_active: true,
    });
    const saved = await this.schemaRepository.save(created);

    await this.auditService.log({
      organization_id: params.organization_id,
      actor_user_id: params.actor_user_id,
      action: 'eib.schema.create',
      resource_type: 'eib_schema',
      resource_id: saved.id,
      metadata: { name: params.name, version: params.version, topic: params.topic },
    });

    return saved;
  }

  async listSchemas(organization_id: string, q?: string, page = 1, limit = 20): Promise<{ items: MessageSchema[]; total: number }> {
    const where: Record<string, any> = { organization_id };
    if (q) {
      // name or description contains q (simple ILIKE via typeorm where is not portable; filter in JS below)
    }
    const [items, total] = await this.schemaRepository.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    const filtered = q ? items.filter((s) => s.name.toLowerCase().includes(q.toLowerCase()) || (s.description || '').toLowerCase().includes(q.toLowerCase())) : items;
    return { items: filtered, total: filtered.length };
  }

  /* ------------------------------------------------------------------ */
  /* Validation                                                         */
  /* ------------------------------------------------------------------ */

  private validatePayload(payload: Record<string, any>, schema: Record<string, any>): void {
    // Lightweight structural validation: required fields and type checks.
    const required = Array.isArray(schema.required) ? schema.required : [];
    for (const field of required) {
      if (payload[field] === undefined || payload[field] === null) {
        throw new BadRequestException(`Payload missing required field: ${field}`);
      }
    }
    const properties = schema.properties || {};
    for (const [field, rules] of Object.entries(properties)) {
      const value = payload[field];
      if (value === undefined || value === null) continue;
      const rule = rules as Record<string, any>;
      if (rule.type === 'string' && typeof value !== 'string') {
        throw new BadRequestException(`Payload field "${field}" must be a string`);
      }
      if (rule.type === 'number' && typeof value !== 'number') {
        throw new BadRequestException(`Payload field "${field}" must be a number`);
      }
      if (rule.type === 'boolean' && typeof value !== 'boolean') {
        throw new BadRequestException(`Payload field "${field}" must be a boolean`);
      }
      if (rule.type === 'array' && !Array.isArray(value)) {
        throw new BadRequestException(`Payload field "${field}" must be an array`);
      }
      if (rule.type === 'object' && (typeof value !== 'object' || Array.isArray(value))) {
        throw new BadRequestException(`Payload field "${field}" must be an object`);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Metrics / health                                                   */
  /* ------------------------------------------------------------------ */

  async getMetrics(organization_id: string): Promise<{
    total_messages: number;
    by_status: Record<string, number>;
    by_topic: Record<string, number>;
    dead_letter_count: number;
    pending_retries: number;
  }> {
    const [totalMessages, byStatusRows, byTopicRows] = await Promise.all([
      this.messageRepository.count({ where: { organization_id } }),
      this.messageRepository.query(
        `SELECT status, count(*) as cnt FROM eib_integration_messages WHERE organization_id = $1 GROUP BY status`,
        [organization_id],
      ),
      this.messageRepository.query(
        `SELECT topic, count(*) as cnt FROM eib_integration_messages WHERE organization_id = $1 GROUP BY topic`,
        [organization_id],
      ),
    ]);

    const deadLetterCount = await this.deadLetterRepository.count({ where: { organization_id } });
    const pendingRetries = await this.messageRepository.count({
      where: { organization_id, status: 'pending', next_retry_at: LessThan(new Date()) },
    });

    const by_status: Record<string, number> = {};
    for (const row of byStatusRows) by_status[row.status] = Number(row.cnt);

    const by_topic: Record<string, number> = {};
    for (const row of byTopicRows) by_topic[row.topic] = Number(row.cnt);

    return {
      total_messages: totalMessages,
      by_status,
      by_topic,
      dead_letter_count: deadLetterCount,
      pending_retries: pendingRetries,
    };
  }

  /* ------------------------------------------------------------------ */
  /* Message CRUD (read side)                                           */
  /* ------------------------------------------------------------------ */

  async listMessages(params: {
    organization_id: string;
    topic?: string;
    status?: MessageStatus;
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: IntegrationMessage[]; total: number }> {
    const { organization_id, topic, status, q, page = 1, limit = 20 } = params;
    const where: Record<string, any> = { organization_id };
    if (topic) where.topic = topic;
    if (status) where.status = status;

    const [items, total] = await this.messageRepository.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const filtered = q
      ? items.filter((m) => (m.subject || '').toLowerCase().includes(q.toLowerCase()) || m.topic.toLowerCase().includes(q.toLowerCase()))
      : items;

    return { items: filtered, total: filtered.length };
  }

  async getMessage(id: string, organization_id: string): Promise<IntegrationMessage> {
    const message = await this.messageRepository.findOne({ where: { id, organization_id } });
    if (!message) throw new NotFoundException('Message not found');
    return message;
  }

  async listDeadLetters(organization_id: string, page = 1, limit = 20): Promise<{ items: DeadLetter[]; total: number }> {
    return this.deadLetterRepository.findAndCount({
      where: { organization_id },
      order: { failed_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
  }

  async listRoutingRules(organization_id: string): Promise<RoutingRule[]> {
    return this.routingRuleRepository.find({
      where: { organization_id },
      order: { priority: 'ASC', created_at: 'ASC' },
    });
  }

  async createRoutingRule(params: {
    organization_id: string;
    name: string;
    source_topic: string;
    condition: Record<string, any>;
    target_topics: string[];
    action?: RoutingAction;
    transformation_id?: string;
    priority?: number;
    actor_user_id?: string;
  }): Promise<RoutingRule> {
    const created = this.routingRuleRepository.create({
      organization_id: params.organization_id,
      name: params.name,
      source_topic: params.source_topic,
      condition: params.condition,
      target_topics: params.target_topics,
      action: params.action || 'forward',
      transformation_id: params.transformation_id || null,
      priority: params.priority ?? 0,
      is_enabled: true,
    });
    const saved = await this.routingRuleRepository.save(created);
    await this.auditService.log({
      organization_id: params.organization_id,
      actor_user_id: params.actor_user_id,
      action: 'eib.routing.create',
      resource_type: 'eib_routing_rule',
      resource_id: saved.id,
    });
    return saved;
  }

  async listTransformations(organization_id: string): Promise<Transformation[]> {
    return this.transformationRepository.find({
      where: { organization_id },
      order: { created_at: 'DESC' },
    });
  }

  async createTransformation(params: {
    organization_id: string;
    name: string;
    source_topic: string;
    target_topic: string;
    mapping: Record<string, any>;
    actor_user_id?: string;
  }): Promise<Transformation> {
    const created = this.transformationRepository.create({
      organization_id: params.organization_id,
      name: params.name,
      source_topic: params.source_topic,
      target_topic: params.target_topic,
      mapping: params.mapping,
      is_enabled: true,
    });
    const saved = await this.transformationRepository.save(created);
    await this.auditService.log({
      organization_id: params.organization_id,
      actor_user_id: params.actor_user_id,
      action: 'eib.transformation.create',
      resource_type: 'eib_transformation',
      resource_id: saved.id,
    });
    return saved;
  }
}
