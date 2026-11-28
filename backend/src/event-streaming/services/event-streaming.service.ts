import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository, In, Between, IsNull, Not } from 'typeorm';
import { createHash, randomUUID } from 'node:crypto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EventStream } from '../entities/event-stream.entity';
import { EventSubscription } from '../entities/event-subscription.entity';
import { EventSchema } from '../entities/event-schema.entity';
import { EventProcessingLog } from '../entities/event-processing-log.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { EventStreamStatus, EventStreamType, EventDeliveryGuarantee } from '../entities/event-stream.entity';
import { EventSubscriptionStatus, EventSubscriptionType, EventProcessingMode } from '../entities/event-subscription.entity';
import { EventSchemaType, EventSchemaStatus, SchemaCompatibility } from '../entities/event-schema.entity';
import { EventProcessingStatus, EventProcessingStage } from '../entities/event-processing-log.entity';

export interface StreamFilters {
  status?: EventStreamStatus[];
  type?: EventStreamType[];
  search?: string;
  page?: number;
  limit?: number;
}

export interface SubscriptionFilters {
  event_stream_id?: string;
  status?: EventSubscriptionStatus[];
  subscription_type?: EventSubscriptionType[];
  consumer_group?: string;
  page?: number;
  limit?: number;
}

export interface SchemaFilters {
  event_stream_id?: string;
  subject?: string;
  status?: EventSchemaStatus[];
  schema_type?: EventSchemaType[];
  page?: number;
  limit?: number;
}

export interface LogFilters {
  event_stream_id?: string;
  subscription_id?: string;
  status?: EventProcessingStatus[];
  stage?: EventProcessingStage[];
  correlation_id?: string;
  event_id?: string;
  timestamp_after?: Date;
  timestamp_before?: Date;
  page?: number;
  limit?: number;
}

@Injectable()
export class EventStreamingService {
  private readonly logger = new Logger(EventStreamingService.name);

  constructor(
    @InjectRepository(EventStream)
    private readonly eventStreamRepo: Repository<EventStream>,
    @InjectRepository(EventSubscription)
    private readonly eventSubscriptionRepo: Repository<EventSubscription>,
    @InjectRepository(EventSchema)
    private readonly eventSchemaRepo: Repository<EventSchema>,
    @InjectRepository(EventProcessingLog)
    private readonly eventProcessingLogRepo: Repository<EventProcessingLog>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== Event Stream Management ====================

  async createEventStream(
    organizationId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      type: EventStreamType;
      connection_config: EventStream['connection_config'];
      delivery_guarantee?: EventDeliveryGuarantee;
      partitions?: number;
      replication_factor?: number;
      retention_config?: EventStream['retention_config'];
      producer_config?: EventStream['producer_config'];
      consumer_config?: EventStream['consumer_config'];
      schema_config?: EventStream['schema_config'];
      monitoring_config?: EventStream['monitoring_config'];
      dead_letter_config?: EventStream['dead_letter_config'];
      transformation_config?: EventStream['transformation_config'];
      access_control?: EventStream['access_control'];
      tags?: Record<string, string>;
      metadata?: Record<string, any>;
    },
  ): Promise<EventStream> {
    const org = await this.orgRepo.findOneBy({ id: organizationId });
    if (!org) {
      throw new Error('Organization not found');
    }

    const existing = await this.eventStreamRepo.findOne({
      where: { organization_id: organizationId, key: data.key },
    });
    if (existing) {
      throw new Error(`Event stream with key '${data.key}' already exists`);
    }

    const stream = this.eventStreamRepo.create({
      organization_id: organizationId,
      key: data.key,
      name: data.name,
      description: data.description,
      type: data.type,
      connection_config: data.connection_config || {},
      delivery_guarantee: data.delivery_guarantee || EventDeliveryGuarantee.AT_LEAST_ONCE,
      partitions: data.partitions || 1,
      replication_factor: data.replication_factor || 1,
      retention_config: data.retention_config,
      producer_config: data.producer_config,
      consumer_config: data.consumer_config,
      schema_config: data.schema_config,
      monitoring_config: data.monitoring_config,
      dead_letter_config: data.dead_letter_config,
      transformation_config: data.transformation_config,
      access_control: data.access_control,
      tags: data.tags,
      metadata: data.metadata,
      status: EventStreamStatus.ACTIVE,
    });

    const saved = await this.eventStreamRepo.save(stream);
    this.eventEmitter.emit('event-stream.created', { eventStream: saved });
    return saved;
  }

  async getEventStreams(organizationId: string, filters: StreamFilters = {}): Promise<{ items: EventStream[]; total: number }> {
    const { status, type, search, page = 1, limit = 20 } = filters;
    const qb = this.eventStreamRepo.createQueryBuilder('stream')
      .where('stream.organization_id = :organizationId', { organizationId });

    if (status?.length) {
      qb.andWhere('stream.status IN (:...status)', { status });
    }
    if (type?.length) {
      qb.andWhere('stream.type IN (:...type)', { type });
    }
    if (search) {
      qb.andWhere('(stream.name ILIKE :search OR stream.key ILIKE :search OR stream.description ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    qb.orderBy('stream.updated_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getEventStreamById(organizationId: string, streamId: string): Promise<EventStream | null> {
    return this.eventStreamRepo.findOne({
      where: { id: streamId, organization_id: organizationId },
      relations: ['organization', 'subscriptions', 'schemas'],
    });
  }

  async updateEventStream(
    organizationId: string,
    streamId: string,
    data: Partial<Pick<EventStream,
      'name' | 'description' | 'connection_config' | 'delivery_guarantee' | 'partitions' |
      'replication_factor' | 'retention_config' | 'producer_config' | 'consumer_config' |
      'schema_config' | 'monitoring_config' | 'dead_letter_config' | 'transformation_config' |
      'access_control' | 'tags' | 'metadata' | 'status'
    >>,
  ): Promise<EventStream> {
    const stream = await this.getEventStreamById(organizationId, streamId);
    if (!stream) {
      throw new Error('Event stream not found');
    }

    Object.assign(stream, data);
    const saved = await this.eventStreamRepo.save(stream);
    this.eventEmitter.emit('event-stream.updated', { eventStream: saved });
    return saved;
  }

  async deleteEventStream(organizationId: string, streamId: string): Promise<void> {
    const stream = await this.getEventStreamById(organizationId, streamId);
    if (!stream) {
      throw new Error('Event stream not found');
    }

    // Check for active subscriptions
    const activeSubs = await this.eventSubscriptionRepo.count({
      where: { event_stream_id: streamId, status: EventSubscriptionStatus.ACTIVE },
    });
    if (activeSubs > 0) {
      throw new Error(`Cannot delete event stream with ${activeSubs} active subscriptions`);
    }

    await this.eventStreamRepo.remove(stream);
    this.eventEmitter.emit('event-stream.deleted', { eventStreamId: streamId });
  }

  async updateStreamMetrics(
    streamId: string,
    metrics: {
      events_produced?: number;
      events_consumed?: number;
      events_failed?: number;
      avg_latency_ms?: number;
      p99_latency_ms?: number;
      current_throughput_eps?: number;
      last_event_at?: Date;
      last_error_at?: Date;
      last_error_message?: string;
    },
  ): Promise<void> {
    await this.eventStreamRepo.increment(
      { id: streamId },
      'total_events_produced',
      metrics.events_produced || 0,
    );
    await this.eventStreamRepo.increment(
      { id: streamId },
      'total_events_consumed',
      metrics.events_consumed || 0,
    );
    await this.eventStreamRepo.increment(
      { id: streamId },
      'total_events_failed',
      metrics.events_failed || 0,
    );

    const updates: Partial<EventStream> = {};
    if (metrics.avg_latency_ms !== undefined) updates.avg_latency_ms = metrics.avg_latency_ms;
    if (metrics.p99_latency_ms !== undefined) updates.p99_latency_ms = metrics.p99_latency_ms;
    if (metrics.current_throughput_eps !== undefined) updates.current_throughput_eps = metrics.current_throughput_eps;
    if (metrics.last_event_at) updates.last_event_at = metrics.last_event_at;
    if (metrics.last_error_at) updates.last_error_at = metrics.last_error_at;
    if (metrics.last_error_message) updates.last_error_message = metrics.last_error_message;

    if (Object.keys(updates).length > 0) {
      await this.eventStreamRepo.update(streamId, updates);
    }
  }

  // ==================== Subscription Management ====================

  async createSubscription(
    organizationId: string,
    data: {
      event_stream_id: string;
      name: string;
      description?: string;
      subscription_type?: EventSubscriptionType;
      consumer_group?: string;
      client_id?: string;
      processing_mode?: EventProcessingMode;
      filter_config?: EventSubscription['filter_config'];
      processing_config?: EventSubscription['processing_config'];
      handler_config?: EventSubscription['handler_config'];
      output_config?: EventSubscription['output_config'];
      scaling_config?: EventSubscription['scaling_config'];
      monitoring_config?: EventSubscription['monitoring_config'];
      metadata?: Record<string, any>;
    },
  ): Promise<EventSubscription> {
    const stream = await this.eventStreamRepo.findOne({
      where: { id: data.event_stream_id, organization_id: organizationId },
    });
    if (!stream) {
      throw new Error('Event stream not found');
    }

    // Check consumer group uniqueness
    if (data.consumer_group) {
      const existing = await this.eventSubscriptionRepo.findOne({
        where: { event_stream_id: data.event_stream_id, consumerGroup: data.consumer_group },
      });
      if (existing) {
        throw new Error(`Subscription with consumer group '${data.consumer_group}' already exists for this stream`);
      }
    }

    const subscription = this.eventSubscriptionRepo.create({
      id: randomUUID(),
      organizationId,
      event_stream_id: data.event_stream_id,
      name: data.name,
      description: data.description,
      subscription_type: data.subscription_type || EventSubscriptionType.CONSUMER_GROUP,
      consumerGroup: data.consumer_group,
      client_id: data.client_id,
      processing_mode: data.processing_mode || EventProcessingMode.REAL_TIME,
      filter_config: data.filter_config,
      processing_config: data.processing_config,
      handler_config: data.handler_config,
      output_config: data.output_config,
      scaling_config: data.scaling_config,
      monitoring_config: data.monitoring_config,
      metadata: data.metadata,
      status: EventSubscriptionStatus.ACTIVE,
    });

    const saved = await this.eventSubscriptionRepo.save(subscription);
    this.eventEmitter.emit('event-subscription.created', { subscription: saved });
    return saved;
  }

  async getSubscriptions(organizationId: string, filters: SubscriptionFilters = {}): Promise<{ items: EventSubscription[]; total: number }> {
    const { event_stream_id, status, subscription_type, consumer_group, page = 1, limit = 20 } = filters;
    const qb = this.eventSubscriptionRepo.createQueryBuilder('sub')
      .where('sub.organizationId = :organizationId', { organizationId });

    if (event_stream_id) {
      qb.andWhere('sub.event_stream_id = :event_stream_id', { event_stream_id });
    }
    if (status?.length) {
      qb.andWhere('sub.status IN (:...status)', { status });
    }
    if (subscription_type?.length) {
      qb.andWhere('sub.subscription_type IN (:...subscription_type)', { subscription_type });
    }
    if (consumer_group) {
      qb.andWhere('sub.consumerGroup = :consumer_group', { consumer_group });
    }

    qb.orderBy('sub.updatedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getSubscriptionById(organizationId: string, subscriptionId: string): Promise<EventSubscription | null> {
    return this.eventSubscriptionRepo.findOne({
      where: { id: subscriptionId, organizationId },
      relations: ['event_stream', 'organization'],
    });
  }

  async updateSubscription(
    organizationId: string,
    subscriptionId: string,
    data: Partial<Pick<EventSubscription,
      'name' | 'description' | 'filter_config' | 'processing_config' | 'handler_config' |
      'output_config' | 'scaling_config' | 'monitoring_config' | 'metadata' | 'status'
    >>,
  ): Promise<EventSubscription> {
    const subscription = await this.getSubscriptionById(organizationId, subscriptionId);
    if (!subscription) {
      throw new Error('Subscription not found');
    }

    Object.assign(subscription, data);
    const saved = await this.eventSubscriptionRepo.save(subscription);
    this.eventEmitter.emit('event-subscription.updated', { subscription: saved });
    return saved;
  }

  async deleteSubscription(organizationId: string, subscriptionId: string): Promise<void> {
    const subscription = await this.getSubscriptionById(organizationId, subscriptionId);
    if (!subscription) {
      throw new Error('Subscription not found');
    }

    await this.eventSubscriptionRepo.remove(subscription);
    this.eventEmitter.emit('event-subscription.deleted', { subscriptionId });
  }

  async pauseSubscription(organizationId: string, subscriptionId: string): Promise<EventSubscription> {
    return this.updateSubscription(organizationId, subscriptionId, { status: EventSubscriptionStatus.PAUSED });
  }

  async resumeSubscription(organizationId: string, subscriptionId: string): Promise<EventSubscription> {
    return this.updateSubscription(organizationId, subscriptionId, { status: EventSubscriptionStatus.ACTIVE });
  }

  async updateSubscriptionMetrics(
    subscriptionId: string,
    metrics: {
      events_processed?: number;
      events_failed?: number;
      events_retried?: number;
      events_dead_lettered?: number;
      avg_processing_time_ms?: number;
      p99_processing_time_ms?: number;
      current_lag?: number;
      max_lag?: number;
      current_throughput_eps?: number;
      last_event_at?: Date;
      last_checkpoint_at?: Date;
      last_error_at?: Date;
      last_error_message?: string;
    },
  ): Promise<void> {
    const updates: Partial<EventSubscription> = {};
    if (metrics.events_processed !== undefined) updates.events_processed = String(metrics.events_processed);
    if (metrics.events_failed !== undefined) updates.events_failed = String(metrics.events_failed);
    if (metrics.events_retried !== undefined) updates.events_retried = String(metrics.events_retried);
    if (metrics.events_dead_lettered !== undefined) updates.events_dead_lettered = String(metrics.events_dead_lettered);
    if (metrics.avg_processing_time_ms !== undefined) updates.avg_processing_time_ms = String(metrics.avg_processing_time_ms);
    if (metrics.p99_processing_time_ms !== undefined) updates.p99_processing_time_ms = String(metrics.p99_processing_time_ms);
    if (metrics.current_lag !== undefined) updates.current_lag = String(metrics.current_lag);
    if (metrics.max_lag !== undefined) updates.max_lag = String(metrics.max_lag);
    if (metrics.current_throughput_eps !== undefined) updates.current_throughput_eps = String(metrics.current_throughput_eps);
    if (metrics.last_event_at) updates.last_event_at = metrics.last_event_at;
    if (metrics.last_checkpoint_at) updates.last_checkpoint_at = metrics.last_checkpoint_at;
    if (metrics.last_error_at) updates.lastErrorAt = metrics.last_error_at;
    if (metrics.last_error_message) updates.last_error_message = metrics.last_error_message;

    if (Object.keys(updates).length > 0) {
      await this.eventSubscriptionRepo.update(subscriptionId, updates);
    }
  }

  // ==================== Schema Registry ====================

  async registerSchema(
    organizationId: string,
    data: {
      event_stream_id: string;
      subject: string;
      schema_type: EventSchemaType;
      schema_definition: string;
      compatibility?: SchemaCompatibility;
      documentation?: EventSchema['documentation'];
      validation_rules?: EventSchema['validation_rules'];
      metadata?: Record<string, any>;
    },
  ): Promise<EventSchema> {
    const stream = await this.eventStreamRepo.findOne({
      where: { id: data.event_stream_id, organization_id: organizationId },
    });
    if (!stream) {
      throw new Error('Event stream not found');
    }

    // Get latest version for this subject
    const latestSchema = await this.eventSchemaRepo.findOne({
      where: { event_stream_id: data.event_stream_id, subject: data.subject },
      order: { version: 'DESC' },
    });

    const version = (latestSchema?.version || 0) + 1;

    // Validate compatibility with previous version
    if (latestSchema && data.compatibility !== SchemaCompatibility.NONE) {
      const compatible = await this.checkSchemaCompatibility(
        latestSchema.schema_definition,
        data.schema_definition,
        data.schema_type,
        data.compatibility || latestSchema.compatibility,
      );
      if (!compatible) {
        throw new Error(`Schema is not compatible with version ${latestSchema.version} (${data.compatibility || latestSchema.compatibility})`);
      }
    }

    // Mark previous versions as not latest
    if (latestSchema) {
      await this.eventSchemaRepo.update(
        { event_stream_id: data.event_stream_id, subject: data.subject, is_latest: true },
        { is_latest: false },
      );
    }

    const schema = this.eventSchemaRepo.create({
      id: randomUUID(),
      organizationId,
      event_stream_id: data.event_stream_id,
      subject: data.subject,
      version,
      schema_type: data.schema_type,
      schema_definition: data.schema_definition,
      type: data.schema_type,
      schema: data.schema_definition,
      hash: createHash('sha256').update(data.schema_definition).digest('hex'),
      status: EventSchemaStatus.REGISTERED,
      compatibility: data.compatibility || SchemaCompatibility.BACKWARD,
      previous_version_id: latestSchema?.id,
      is_latest: true,
      documentation: data.documentation,
      validation_rules: data.validation_rules,
      metadata: data.metadata,
    });

    const saved = await this.eventSchemaRepo.save(schema);
    this.eventEmitter.emit('event-schema.registered', { eventSchema: saved });
    return saved;
  }

  private async checkSchemaCompatibility(
    oldSchema: string,
    newSchema: string,
    schemaType: EventSchemaType,
    compatibility: SchemaCompatibility,
  ): Promise<boolean> {
    // Simplified compatibility check - in production, use proper schema registry logic
    // For now, always return true for NONE compatibility
    if (compatibility === SchemaCompatibility.NONE) return true;

    try {
      const oldParsed = JSON.parse(oldSchema);
      const newParsed = JSON.parse(newSchema);
      // Basic structural comparison
      return this.compareSchemas(oldParsed, newParsed, compatibility);
    } catch {
      return true; // If parsing fails, assume compatible
    }
  }

  private compareSchemas(oldSchema: any, newSchema: any, compatibility: SchemaCompatibility): boolean {
    // Simplified comparison - check required fields exist
    const oldFields = this.extractFields(oldSchema);
    const newFields = this.extractFields(newSchema);

    switch (compatibility) {
      case SchemaCompatibility.BACKWARD:
      case SchemaCompatibility.BACKWARD_TRANSITIVE:
        // New schema can read old data - all old required fields must exist in new
        return oldFields.required.every(f => newFields.all.has(f));
      case SchemaCompatibility.FORWARD:
      case SchemaCompatibility.FORWARD_TRANSITIVE:
        // Old schema can read new data - all new required fields must exist in old
        return newFields.required.every(f => oldFields.all.has(f));
      case SchemaCompatibility.FULL:
      case SchemaCompatibility.FULL_TRANSITIVE:
        // Both directions
        return oldFields.required.every(f => newFields.all.has(f)) &&
               newFields.required.every(f => oldFields.all.has(f));
      default:
        return true;
    }
  }

  private extractFields(schema: any): { all: Set<string>; required: string[] } {
    const fields = new Set<string>();
    const required: string[] = [];

    const traverse = (obj: any, prefix = '') => {
      if (!obj || typeof obj !== 'object') return;
      if (obj.type === 'record' && obj.fields) {
        for (const field of obj.fields) {
          const fieldName = prefix ? `${prefix}.${field.name}` : field.name;
          fields.add(fieldName);
          if (field.default === undefined && field.type !== 'null') {
            required.push(fieldName);
          }
          if (field.type && typeof field.type === 'object') {
            traverse(field.type, fieldName);
          }
        }
      }
      if (obj.properties) {
        for (const [key, value] of Object.entries(obj.properties)) {
          const fieldName = prefix ? `${prefix}.${key}` : key;
          fields.add(fieldName);
          if (obj.required?.includes(key)) {
            required.push(fieldName);
          }
          if (value && typeof value === 'object') {
            traverse(value, fieldName);
          }
        }
      }
    };

    traverse(schema);
    return { all: fields, required };
  }

  async getSchemas(organizationId: string, filters: SchemaFilters = {}): Promise<{ items: EventSchema[]; total: number }> {
    const { event_stream_id, subject, status, schema_type, page = 1, limit = 20 } = filters;
    const qb = this.eventSchemaRepo.createQueryBuilder('schema')
      .where('schema.organizationId = :organizationId', { organizationId });

    if (event_stream_id) {
      qb.andWhere('schema.event_stream_id = :event_stream_id', { event_stream_id });
    }
    if (subject) {
      qb.andWhere('schema.subject = :subject', { subject });
    }
    if (status?.length) {
      qb.andWhere('schema.status IN (:...status)', { status });
    }
    if (schema_type?.length) {
      qb.andWhere('schema.schema_type IN (:...schema_type)', { schema_type });
    }

    qb.orderBy('schema.subject', 'ASC')
      .addOrderBy('schema.version', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getSchemaById(organizationId: string, schemaId: string): Promise<EventSchema | null> {
    return this.eventSchemaRepo.findOne({
      where: { id: schemaId, organizationId },
      relations: ['event_stream', 'previous_version'],
    });
  }

  async getLatestSchema(organizationId: string, eventStreamId: string, subject: string): Promise<EventSchema | null> {
    return this.eventSchemaRepo.findOne({
      where: { event_stream_id: eventStreamId, subject, is_latest: true, organizationId },
    });
  }

  async deprecateSchema(organizationId: string, schemaId: string, reason: string): Promise<EventSchema> {
    const schema = await this.getSchemaById(organizationId, schemaId);
    if (!schema) {
      throw new Error('Schema not found');
    }

    schema.status = EventSchemaStatus.DEPRECATED;
    schema.is_deprecated = true;
    schema.deprecated_at = new Date();
    schema.deprecation_reason = reason;

    const saved = await this.eventSchemaRepo.save(schema);
    this.eventEmitter.emit('event-schema.deprecated', { eventSchema: saved });
    return saved;
  }

  // ==================== Processing Logs ====================

  async logEventProcessing(
    organizationId: string,
    data: {
      event_stream_id: string;
      subscription_id?: string;
      event_id: string;
      correlation_id?: string;
      causation_id?: string;
      topic?: string;
      partition?: number;
      offset?: string;
      event_key?: string;
      event_headers?: Record<string, string>;
      event_payload?: string;
      parsed_payload?: Record<string, any>;
      schema_id?: string;
      schema_version?: number;
      status: EventProcessingStatus;
      stage: EventProcessingStage;
      attempt_number?: number;
      processing_time_ms?: number;
      stage_time_ms?: number;
      error_message?: string;
      error_details?: EventProcessingLog['error_details'];
      retry_after_ms?: number;
      transformation_applied?: EventProcessingLog['transformation_applied'];
      routing_decision?: EventProcessingLog['routing_decision'];
      output_results?: EventProcessingLog['output_results'];
      metrics?: EventProcessingLog['metrics'];
      context?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<EventProcessingLog> {
    const logData: DeepPartial<EventProcessingLog> = {
      organization_id: organizationId,
      ...data,
    };
    const log = this.eventProcessingLogRepo.create(logData);

    return this.eventProcessingLogRepo.save(log);
  }

  async getProcessingLogs(organizationId: string, filters: LogFilters = {}): Promise<{ items: EventProcessingLog[]; total: number }> {
    const { event_stream_id, subscription_id, status, stage, correlation_id, event_id, timestamp_after, timestamp_before, page = 1, limit = 50 } = filters;
    const qb = this.eventProcessingLogRepo.createQueryBuilder('log')
      .where('log.organization_id = :organizationId', { organizationId });

    if (event_stream_id) {
      qb.andWhere('log.event_stream_id = :event_stream_id', { event_stream_id });
    }
    if (subscription_id) {
      qb.andWhere('log.subscription_id = :subscription_id', { subscription_id });
    }
    if (status?.length) {
      qb.andWhere('log.status IN (:...status)', { status });
    }
    if (stage?.length) {
      qb.andWhere('log.stage IN (:...stage)', { stage });
    }
    if (correlation_id) {
      qb.andWhere('log.correlation_id = :correlation_id', { correlation_id });
    }
    if (event_id) {
      qb.andWhere('log.event_id = :event_id', { event_id });
    }
    if (timestamp_after) {
      qb.andWhere('log.timestamp >= :timestamp_after', { timestamp_after });
    }
    if (timestamp_before) {
      qb.andWhere('log.timestamp <= :timestamp_before', { timestamp_before });
    }

    qb.orderBy('log.timestamp', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getProcessingStats(
    organizationId: string,
    eventStreamId: string,
    timeWindowHours: number = 24,
  ): Promise<{
    total_events: number;
    success_rate: number;
    avg_processing_time_ms: number;
    p99_processing_time_ms: number;
    throughput_eps: number;
    error_breakdown: Record<string, number>;
    stage_breakdown: Record<string, { count: number; avg_time_ms: number }>;
  }> {
    const since = new Date(Date.now() - timeWindowHours * 60 * 60 * 1000);

    const logs = await this.eventProcessingLogRepo.find({
      where: {
        organization_id: organizationId,
        event_stream_id: eventStreamId,
        timestamp: In([since, new Date()]),
      },
    });

    const total = logs.length;
    const successful = logs.filter(l => l.status === EventProcessingStatus.SUCCESS).length;
    const successRate = total > 0 ? successful / total : 1;

    const processingTimes = logs
      .filter(l => l.processing_time_ms !== null)
      .map(l => l.processing_time_ms!);
    const avgProcessingTime = processingTimes.length > 0
      ? processingTimes.reduce((a, b) => a + b, 0) / processingTimes.length
      : 0;
    const sortedTimes = [...processingTimes].sort((a, b) => a - b);
    const p99Index = Math.floor(sortedTimes.length * 0.99);
    const p99ProcessingTime = sortedTimes[p99Index] || 0;

    const errorBreakdown: Record<string, number> = {};
    for (const log of logs) {
      if (log.error_details?.code) {
        errorBreakdown[log.error_details.code] = (errorBreakdown[log.error_details.code] || 0) + 1;
      } else if (log.status === EventProcessingStatus.FAILED) {
        errorBreakdown['unknown'] = (errorBreakdown['unknown'] || 0) + 1;
      }
    }

    const stageBreakdown: Record<string, { count: number; avg_time_ms: number }> = {};
    for (const log of logs) {
      if (!stageBreakdown[log.stage]) {
        stageBreakdown[log.stage] = { count: 0, avg_time_ms: 0 };
      }
      stageBreakdown[log.stage].count++;
      if (log.stage_time_ms) {
        const prev = stageBreakdown[log.stage];
        prev.avg_time_ms = (prev.avg_time_ms * (prev.count - 1) + log.stage_time_ms) / prev.count;
      }
    }

    const timeRangeMs = timeWindowHours * 60 * 60 * 1000;
    const throughput = total / (timeRangeMs / 1000);

    return {
      total_events: total,
      success_rate: successRate,
      avg_processing_time_ms: avgProcessingTime,
      p99_processing_time_ms: p99ProcessingTime,
      throughput_eps: throughput,
      error_breakdown: errorBreakdown,
      stage_breakdown: stageBreakdown,
    };
  }

  // ==================== Dashboard ====================

  async getStreamingDashboard(organizationId: string): Promise<{
    total_streams: number;
    active_streams: number;
    total_subscriptions: number;
    active_subscriptions: number;
    total_events_24h: number;
    avg_success_rate: number;
    avg_latency_ms: number;
    top_streams_by_volume: EventStream[];
    lagging_subscriptions: EventSubscription[];
    recent_errors: EventProcessingLog[];
  }> {
    const totalStreams = await this.eventStreamRepo.count({ where: { organization_id: organizationId } });
    const activeStreams = await this.eventStreamRepo.count({
      where: { organization_id: organizationId, status: EventStreamStatus.ACTIVE },
    });

    const totalSubscriptions = await this.eventSubscriptionRepo.count({ where: { organizationId } });
    const activeSubscriptions = await this.eventSubscriptionRepo.count({
      where: { organizationId, status: EventSubscriptionStatus.ACTIVE },
    });

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const logs24h = await this.eventProcessingLogRepo.find({
      where: { organization_id: organizationId, timestamp: In([since, new Date()]) },
    });

    const totalEvents24h = logs24h.length;
    const successful24h = logs24h.filter(l => l.status === EventProcessingStatus.SUCCESS).length;
    const avgSuccessRate = totalEvents24h > 0 ? successful24h / totalEvents24h : 1;

    const latencies = logs24h.filter(l => l.processing_time_ms).map(l => l.processing_time_ms!);
    const avgLatency = latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;

    const topStreams = await this.eventStreamRepo.find({
      where: { organization_id: organizationId },
      order: { total_events_produced: 'DESC' },
      take: 5,
    });

    const laggingSubs = await this.eventSubscriptionRepo.find({
      where: { organizationId, status: EventSubscriptionStatus.ACTIVE },
      order: { current_lag: 'DESC' },
      take: 10,
    });

    const recentErrors = await this.eventProcessingLogRepo.find({
      where: { organization_id: organizationId, status: EventProcessingStatus.FAILED },
      order: { timestamp: 'DESC' },
      take: 10,
    });

    return {
      total_streams: totalStreams,
      active_streams: activeStreams,
      total_subscriptions: totalSubscriptions,
      active_subscriptions: activeSubscriptions,
      total_events_24h: totalEvents24h,
      avg_success_rate: avgSuccessRate,
      avg_latency_ms: avgLatency,
      top_streams_by_volume: topStreams,
      lagging_subscriptions: laggingSubs,
      recent_errors: recentErrors,
    };
  }
}
