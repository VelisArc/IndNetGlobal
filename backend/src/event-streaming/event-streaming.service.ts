import { forwardRef, Inject, Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DeepPartial, In, LessThan, MoreThan } from 'typeorm';
import { createHash, randomUUID } from 'crypto';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventTopic, TopicStatus, TopicConfig } from './entities/event-topic.entity';
import { EventSubscription, SubscriptionStatus, SubscriptionType, OffsetResetStrategy } from './entities/event-subscription.entity';
import { EventMessage, MessageStatus, DeliveryGuarantee } from './entities/event-message.entity';
import { DeadLetterEntry, DeadLetterStatus } from './entities/dead-letter-entry.entity';
import { EventSchema, SchemaType, SchemaStatus, CompatibilityLevel } from './entities/event-schema.entity';
import { ConsumerGroup } from './entities/consumer-group.entity';
import { ProcessingMetrics } from './entities/processing-metrics.entity';
import { KafkaProducerService } from './kafka-producer.service';
import { KafkaConsumerService } from './kafka-consumer.service';
import { PulsarProducerService } from './pulsar-producer.service';
import { PulsarConsumerService } from './pulsar-consumer.service';
import { SchemaRegistryService } from './schema-registry.service';
import { TopicManagerService } from './topic-manager.service';
import { EventProcessorService } from './event-processor.service';
import { DeadLetterQueueService } from './dead-letter-queue.service';

export interface PublishEventParams {
  organizationId: string;
  topic: string;
  key?: string;
  payload: any;
  headers?: Record<string, string>;
  correlationId?: string;
  causationId?: string;
  deliveryGuarantee?: 'at_most_once' | 'at_least_once' | 'exactly_once';
  schemaId?: string;
  expiresAt?: Date;
  partition?: number;
}

export interface CreateTopicParams {
  organizationId: string;
  name: string;
  category: string;
  description?: string;
  partitions?: number;
  replicationFactor?: number;
  cleanupPolicy?: 'delete' | 'compact' | 'compact,delete';
  retentionMs?: number;
  retentionBytes?: number;
  config?: Record<string, any>;
}

export interface CreateSubscriptionParams {
  organizationId: string;
  topic: string;
  consumerGroup: string;
  subscriberId: string;
  subscriberName: string;
  type?: 'consumer_group' | 'exactly_once' | 'at_least_once' | 'at_most_once';
  offsetReset?: 'earliest' | 'latest' | 'none';
  filter?: any;
  deadLetterConfig?: any;
}

@Injectable()
export class EventStreamingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventStreamingService.name);
  private initialized = false;

  constructor(
    @InjectRepository(EventTopic)
    private readonly topicRepository: Repository<EventTopic>,
    @InjectRepository(EventSubscription)
    private readonly subscriptionRepository: Repository<EventSubscription>,
    @InjectRepository(EventMessage)
    private readonly messageRepository: Repository<EventMessage>,
    @InjectRepository(DeadLetterEntry)
    private readonly dlqRepository: Repository<DeadLetterEntry>,
    @InjectRepository(EventSchema)
    private readonly schemaRepository: Repository<EventSchema>,
    @InjectRepository(ConsumerGroup)
    private readonly consumerGroupRepository: Repository<ConsumerGroup>,
    @InjectRepository(ProcessingMetrics)
    private readonly metricsRepository: Repository<ProcessingMetrics>,
    private readonly kafkaProducer: KafkaProducerService,
    private readonly kafkaConsumer: KafkaConsumerService,
    private readonly pulsarProducer: PulsarProducerService,
    private readonly pulsarConsumer: PulsarConsumerService,
    private readonly schemaRegistry: SchemaRegistryService,
    private readonly topicManager: TopicManagerService,
    @Inject(forwardRef(() => EventProcessorService))
    private readonly eventProcessor: EventProcessorService,
    @Inject(forwardRef(() => DeadLetterQueueService))
    private readonly dlqService: DeadLetterQueueService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    this.initialized = true;
    this.logger.log('Event Streaming Service initialized');
  }

  async onModuleDestroy() {
    await this.shutdownProviders();
    this.initialized = false;
    this.logger.log('Event Streaming Service stopped');
  }

  private async shutdownProviders() {
    await Promise.all([
      this.kafkaProducer.disconnect(),
      this.kafkaConsumer.disconnectAll(),
      this.pulsarProducer.disconnect(),
      this.pulsarConsumer.disconnectAll(),
    ]);
  }

  // ============ TOPIC MANAGEMENT ============

  async createTopic(params: CreateTopicParams): Promise<EventTopic> {
    // Validate topic name
    if (!this.isValidTopicName(params.name)) {
      throw new Error('Invalid topic name. Use lowercase, numbers, dots, dashes, underscores only.');
    }

    const existing = await this.topicRepository.findOne({
      where: { name: params.name },
    });
    if (existing) throw new Error(`Topic ${params.name} already exists`);

    // Create topic in Kafka/Pulsar
    await this.topicManager.createTopic({
      name: params.name,
      partitions: params.partitions || 1,
      replicationFactor: params.replicationFactor || 3,
      config: params.config,
      retentionMs: params.retentionMs,
      retentionBytes: params.retentionBytes,
      cleanupPolicy: params.cleanupPolicy,
    });

    const topic = this.topicRepository.create({
      id: randomUUID(),
      organizationId: params.organizationId,
      name: params.name,
      category: params.category,
      description: params.description,
      partitions: params.partitions || 1,
      replicationFactor: params.replicationFactor || 3,
      retentionMs: String(params.retentionMs ?? 604800000),
      retentionBytes: String(params.retentionBytes ?? -1),
      cleanupPolicy: params.cleanupPolicy || 'delete',
      config: params.config as TopicConfig,
      status: TopicStatus.ACTIVE,
    } as DeepPartial<EventTopic>);

    const saved = await this.topicRepository.save(topic);

    this.eventEmitter.emit('topic.created', { topicId: saved.id, name: saved.name });
    this.logger.log(`Created topic: ${params.name}`);

    return saved;
  }

  async getTopic(name: string, organizationId: string): Promise<EventTopic | null> {
    return this.topicRepository.findOne({ where: { name, organizationId } });
  }

  async listTopics(organizationId: string, filters?: {
    category?: string;
    status?: TopicStatus;
    limit?: number;
    offset?: number;
  }): Promise<EventTopic[]> {
    const query = this.topicRepository.createQueryBuilder('t')
      .where('t.organizationId = :organizationId', { organizationId });

    if (filters?.category) query.andWhere('t.category = :category', { category: filters.category });
    if (filters?.status) query.andWhere('t.status = :status', { status: filters.status });

    query.orderBy('t.createdAt', 'DESC');
    if (filters?.limit) query.limit(filters.limit);
    if (filters?.offset) query.offset(filters.offset);

    return query.getMany();
  }

  async updateTopic(
    name: string,
    organizationId: string,
    updates: Partial<Pick<EventTopic, 'description' | 'category' | 'status' | 'metadata' | 'tags'>>,
  ): Promise<EventTopic> {
    const topic = await this.getTopic(name, organizationId);
    if (!topic) throw new Error(`Topic ${name} not found`);
    await this.topicRepository.update(
      { id: topic.id, organizationId },
      {
        description: updates.description,
        category: updates.category,
        status: updates.status,
        metadata: updates.metadata,
        tags: updates.tags,
      },
    );
    return (await this.topicRepository.findOneBy({ id: topic.id, organizationId }))!;
  }

  async deleteTopic(name: string, organizationId: string): Promise<void> {
    const topic = await this.getTopic(name, organizationId);
    if (!topic) throw new Error(`Topic ${name} not found`);
    await this.topicManager.deleteTopic(name);
    await this.topicRepository.update({ id: topic.id, organizationId }, { status: TopicStatus.INACTIVE });
    this.eventEmitter.emit('topic.deleted', { name });
  }

  // ============ EVENT PUBLISHING ============

  async publishEvent(params: PublishEventParams): Promise<EventMessage> {
    const topic = await this.topicRepository.findOne({ where: { name: params.topic, organizationId: params.organizationId } });
    if (!topic) throw new Error(`Topic ${params.topic} not found`);

    // Validate schema if provided
    if (params.schemaId) {
      await this.schemaRegistry.validateEvent(params.schemaId, params.payload);
    }

    const message = this.messageRepository.create({
      id: randomUUID(),
      organizationId: params.organizationId,
      topicId: topic.id,
      key: params.key,
      headers: {
        ...params.headers,
        'content-type': 'application/json',
        'x-correlation-id': params.correlationId || randomUUID(),
        'x-causation-id': params.causationId,
        'x-published-at': new Date().toISOString(),
        'x-organization-id': params.organizationId,
      },
      payload: params.payload,
      correlationId: params.correlationId || randomUUID(),
      causationId: params.causationId,
      status: MessageStatus.PENDING,
      deliveryGuarantee: (params.deliveryGuarantee || 'at_least_once') as DeliveryGuarantee,
      expiresAt: params.expiresAt,
      partition: params.partition,
      tracing: {
        traceId: params.correlationId || randomUUID(),
        spanId: randomUUID().replace(/-/g, '').substring(0, 16),
        sampled: true,
      },
    } as DeepPartial<EventMessage>);

    const saved = await this.messageRepository.save(message);

    // Publish to Kafka/Pulsar
    try {
      const result = await this.publishToBrokers(topic, saved);

      saved.status = MessageStatus.PRODUCED;
      saved.producedAt = new Date();
      if (result.partition !== undefined) saved.partition = result.partition;
      if (result.offset !== undefined) saved.offset = result.offset;

      await this.messageRepository.save(saved);

      this.eventEmitter.emit('event.published', {
        messageId: saved.id,
        topic: topic.name,
        correlationId: saved.correlationId,
      });

      return saved;
    } catch (error) {
      saved.status = MessageStatus.FAILED;
      saved.error = error.message;
      await this.messageRepository.save(saved);
      throw error;
    }
  }

  async publishBatch(params: {
    organizationId: string;
    topic: string;
    events: Array<Omit<PublishEventParams, 'topic' | 'organizationId'>>;
  }): Promise<EventMessage[]> {
    const topic = await this.topicRepository.findOne({ where: { name: params.topic, organizationId: params.organizationId } });
    if (!topic) throw new Error(`Topic ${params.topic} not found`);

    const messages = params.events.map(event => this.messageRepository.create({
      id: randomUUID(),
      organizationId: params.organizationId,
      topicId: topic.id,
      key: event.key,
      headers: {
        ...event.headers,
        'content-type': 'application/json',
        'x-correlation-id': event.correlationId || randomUUID(),
        'x-causation-id': event.causationId,
        'x-published-at': new Date().toISOString(),
        'x-organization-id': params.organizationId,
      },
      payload: event.payload,
      correlationId: event.correlationId || randomUUID(),
      causationId: event.causationId,
      status: MessageStatus.PENDING,
      deliveryGuarantee: (event.deliveryGuarantee || 'at_least_once') as DeliveryGuarantee,
      expiresAt: event.expiresAt ? new Date(event.expiresAt.getTime()) : undefined,
      partition: event.partition,
    } as DeepPartial<EventMessage>));

    const saved = await this.messageRepository.save(messages);

    // Batch publish
    try {
      await this.publishBatchToBrokers(topic, saved);

      for (const msg of saved) {
        msg.status = MessageStatus.PRODUCED;
        msg.producedAt = new Date();
      }
      await this.messageRepository.save(saved);

      return saved;
    } catch (error) {
      for (const msg of saved) {
        msg.status = MessageStatus.FAILED;
        msg.error = error.message;
      }
      await this.messageRepository.save(saved);
      throw error;
    }
  }

  private async publishToBrokers(topic: EventTopic, message: EventMessage): Promise<{ partition?: number; offset: string }> {
    // Try Kafka first, fallback to Pulsar
    try {
      return await this.kafkaProducer.send({
        topic: topic.name,
        messages: [{
          key: message.key,
          value: JSON.stringify(message.payload),
          headers: message.headers,
          partition: message.partition,
        }],
      });
    } catch (kafkaError) {
      this.logger.warn(`Kafka publish failed, trying Pulsar: ${kafkaError.message}`);
      const result = await this.pulsarProducer.send({
        topic: topic.name,
        messages: [{
          key: message.key,
          value: JSON.stringify(message.payload),
          properties: message.headers,
        }],
      });
      return { partition: result.partition, offset: result.messageId };
    }
  }

  private async publishBatchToBrokers(topic: EventTopic, messages: EventMessage[]): Promise<void> {
    try {
      await this.kafkaProducer.sendBatch({
        topic: topic.name,
        messages: messages.map(m => ({
          key: m.key,
          value: JSON.stringify(m.payload),
          headers: m.headers,
          partition: m.partition,
        })),
      });
    } catch (kafkaError) {
      this.logger.warn(`Kafka batch publish failed, trying Pulsar: ${kafkaError.message}`);
      await this.pulsarProducer.sendBatch({
        topic: topic.name,
        messages: messages.map(m => ({
          key: m.key,
          value: JSON.stringify(m.payload),
          properties: m.headers,
        })),
      });
    }
  }

  // ============ SUBSCRIPTION MANAGEMENT ============

  async createSubscription(params: CreateSubscriptionParams): Promise<EventSubscription> {
    const topic = await this.topicRepository.findOne({ where: { name: params.topic, organizationId: params.organizationId } });
    if (!topic) throw new Error(`Topic ${params.topic} not found`);

    const subscription = this.subscriptionRepository.create({
      id: randomUUID(),
      organizationId: params.organizationId,
      topicId: topic.id,
      consumerGroup: params.consumerGroup,
      subscriberId: params.subscriberId,
      subscriberName: params.subscriberName,
      type: (params.type || SubscriptionType.CONSUMER_GROUP) as SubscriptionType,
      offsetReset: (params.offsetReset || OffsetResetStrategy.LATEST) as OffsetResetStrategy,
      filter: params.filter,
      deadLetterConfig: params.deadLetterConfig,
      status: SubscriptionStatus.ACTIVE,
    } as DeepPartial<EventSubscription>);

    const saved = await this.subscriptionRepository.save(subscription);

    // Start consumer
    await this.startConsumer(saved);

    this.eventEmitter.emit('subscription.created', { subscriptionId: saved.id });
    return saved;
  }

  async getSubscription(id: string, organizationId?: string): Promise<EventSubscription | null> {
    return this.subscriptionRepository.findOne({
      where: organizationId ? { id, organizationId } : { id },
      relations: ['topic'],
    });
  }

  async listSubscriptions(organizationId: string, filters?: {
    topicId?: string;
    status?: SubscriptionStatus;
    subscriberId?: string;
  }): Promise<EventSubscription[]> {
    const query = this.subscriptionRepository.createQueryBuilder('s')
      .where('s.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('s.topic', 'topic');

    if (filters?.topicId) query.andWhere('s.topicId = :topicId', { topicId: filters.topicId });
    if (filters?.status) query.andWhere('s.status = :status', { status: filters.status });
    if (filters?.subscriberId) query.andWhere('s.subscriberId = :subscriberId', { subscriberId: filters.subscriberId });

    query.orderBy('s.createdAt', 'DESC');
    return query.getMany();
  }

  async pauseSubscription(id: string, organizationId?: string): Promise<EventSubscription> {
    const sub = await this.getSubscription(id, organizationId);
    if (!sub) throw new Error('Subscription not found');

    sub.status = SubscriptionStatus.PAUSED;
    await this.subscriptionRepository.save(sub);
    await this.kafkaConsumer.pause(sub.consumerGroup);

    this.eventEmitter.emit('subscription.paused', { subscriptionId: id });
    return sub;
  }

  async resumeSubscription(id: string, organizationId?: string): Promise<EventSubscription> {
    const sub = await this.getSubscription(id, organizationId);
    if (!sub) throw new Error('Subscription not found');

    sub.status = SubscriptionStatus.ACTIVE;
    await this.subscriptionRepository.save(sub);
    await this.kafkaConsumer.resume(sub.consumerGroup);

    this.eventEmitter.emit('subscription.resumed', { subscriptionId: id });
    return sub;
  }

  async deleteSubscription(id: string, organizationId?: string): Promise<void> {
    const sub = await this.getSubscription(id, organizationId);
    if (!sub) throw new Error('Subscription not found');

    await this.kafkaConsumer.unsubscribe(sub.consumerGroup, sub.topic.name);
    await this.subscriptionRepository.delete(id);

    this.eventEmitter.emit('subscription.deleted', { subscriptionId: id });
  }

  private async startConsumer(subscription: EventSubscription): Promise<void> {
    // Implementation would start actual Kafka/Pulsar consumer
    this.logger.log(`Starting consumer for subscription: ${subscription.id}`);
  }

  // ============ DEAD LETTER QUEUE ============

  async getDeadLetterEntries(filters: {
    organizationId: string;
    topicId?: string;
    subscriptionId?: string;
    status?: DeadLetterStatus;
    fromDate?: Date;
    toDate?: Date;
    limit?: number;
    offset?: number;
  }): Promise<DeadLetterEntry[]> {
    const query = this.dlqRepository.createQueryBuilder('dlq')
      .where('dlq.organizationId = :organizationId', { organizationId: filters.organizationId });

    if (filters.topicId) query.andWhere('dlq.originalTopicId = :topicId', { topicId: filters.topicId });
    if (filters.subscriptionId) query.andWhere('dlq.subscriptionId = :subscriptionId', { subscriptionId: filters.subscriptionId });
    if (filters.status) query.andWhere('dlq.status = :status', { status: filters.status });
    if (filters.fromDate) query.andWhere('dlq.createdAt >= :fromDate', { fromDate: filters.fromDate });
    if (filters.toDate) query.andWhere('dlq.createdAt <= :toDate', { toDate: filters.toDate });

    query.orderBy('dlq.createdAt', 'DESC');
    if (filters.limit) query.limit(filters.limit);
    if (filters.offset) query.offset(filters.offset);

    return query.getMany();
  }

  async retryDeadLetter(id: string, modifiedPayload?: any): Promise<DeadLetterEntry> {
    const entry = await this.dlqRepository.findOne({ where: { id } });
    if (!entry) throw new Error('Dead letter entry not found');

    entry.status = DeadLetterStatus.RETRYING;
    entry.retryCount++;
    entry.retryHistory.push({
      attempt: entry.retryCount,
      timestamp: new Date(),
      success: false,
    });

    if (modifiedPayload) {
      entry.resolution = {
        action: 'modify_payload',
        modifiedPayload,
      };
    }

    await this.dlqRepository.save(entry);

    // Republish
    try {
      await this.publishEvent({
        organizationId: entry.organizationId,
        topic: entry.originalTopic,
        key: entry.originalKey,
        payload: modifiedPayload || entry.originalPayload,
        headers: entry.originalHeaders,
        correlationId: entry.originalHeaders['x-correlation-id'],
        causationId: entry.originalHeaders['x-causation-id'],
      });

      entry.status = DeadLetterStatus.RESOLVED;
      entry.resolution = { action: 'retry', notes: 'Retried successfully' };
      entry.resolvedAt = new Date();
    } catch (error) {
      entry.status = DeadLetterStatus.PENDING;
      entry.error = { ...entry.error, message: error.message };
      entry.nextRetryAt = new Date(Date.now() + 60000);
    }

    await this.dlqRepository.save(entry);
    return entry;
  }

  async resolveDeadLetter(id: string, resolution: { action: string; notes?: string }): Promise<DeadLetterEntry> {
    const entry = await this.dlqRepository.findOne({ where: { id } });
    if (!entry) throw new Error('Dead letter entry not found');

    entry.status = DeadLetterStatus.RESOLVED;
    entry.resolution = {
      action: resolution.action as any,
      notes: resolution.notes,
    };
    entry.resolvedAt = new Date();

    return this.dlqRepository.save(entry);
  }

  // ============ SCHEMA REGISTRY ============

  async registerSchema(params: {
    organizationId: string;
    topicId?: string;
    subject: string;
    type: SchemaType;
    schema: string;
    compatibility?: 'BACKWARD' | 'FORWARD' | 'FULL' | 'NONE';
    createdBy: string;
  }): Promise<EventSchema> {
    const schema = this.schemaRepository.create({
      id: randomUUID(),
      organizationId: params.organizationId,
      topicId: params.topicId,
      subject: params.subject,
      type: params.type,
      version: 1,
      schema: params.schema,
      hash: createHash('sha256').update(params.schema).digest('hex').substring(0, 16),
      status: SchemaStatus.DRAFT,
      compatibility: (params.compatibility || 'BACKWARD') as CompatibilityLevel,
      createdBy: params.createdBy,
    } as DeepPartial<EventSchema>);

    return this.schemaRegistry.registerSchema(schema);
  }

  async getSchema(subject: string, version?: number): Promise<EventSchema | null> {
    return this.schemaRegistry.getSchema(subject, version);
  }

  // ============ METRICS & MONITORING ============

  async getTopicMetrics(topicId: string, from: Date, to: Date): Promise<ProcessingMetrics[]> {
    return this.metricsRepository.find({
      where: {
        topicId,
        timestamp: { $gte: from, $lte: to } as any,
      },
      order: { timestamp: 'ASC' },
    });
  }

  async getSubscriptionMetrics(subscriptionId: string, from: Date, to: Date): Promise<ProcessingMetrics[]> {
    return this.metricsRepository.find({
      where: {
        subscriptionId,
        timestamp: { $gte: from, $lte: to } as any,
      },
      order: { timestamp: 'ASC' },
    });
  }

  async getConsumerGroupLag(groupId: string): Promise<ConsumerGroup | null> {
    return this.consumerGroupRepository.findOne({ where: { groupId } });
  }

  async getSystemHealth(): Promise<{
    topics: number;
    activeTopics: number;
    subscriptions: number;
    activeSubscriptions: number;
    messagesPerSecond: number;
    errorRate: number;
    deadLetterCount: number;
    consumerGroups: number;
  }> {
    const [topics, subs, dlq, groups] = await Promise.all([
      this.topicRepository.count(),
      this.subscriptionRepository.count({ where: { status: SubscriptionStatus.ACTIVE } }),
      this.dlqRepository.count({ where: { status: In([DeadLetterStatus.PENDING, DeadLetterStatus.RETRYING]) } }),
      this.consumerGroupRepository.count(),
    ]);

    return {
      topics,
      activeTopics: topics, // Would filter by status
      subscriptions: subs,
      activeSubscriptions: subs,
      messagesPerSecond: 0, // Would calculate from metrics
      errorRate: 0,
      deadLetterCount: dlq,
      consumerGroups: groups,
    };
  }

  // ============ SCHEDULED TASKS ============

  @Cron(CronExpression.EVERY_MINUTE)
  async collectMetrics() {
    // Collect and aggregate metrics from all topics/subscriptions
    this.logger.debug('Collecting processing metrics...');
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupOldData() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    await this.messageRepository.delete({
      createdAt: LessThan(thirtyDaysAgo),
      status: In([MessageStatus.CONSUMED, MessageStatus.FAILED, MessageStatus.DEAD_LETTER, MessageStatus.EXPIRED]),
    });

    await this.metricsRepository.delete({
      createdAt: LessThan(thirtyDaysAgo),
    });

    this.logger.log('Cleaned up old event streaming data');
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async archiveDeadLetters() {
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

    await this.dlqRepository.update(
      {
        status: DeadLetterStatus.RESOLVED,
        resolvedAt: LessThan(ninetyDaysAgo) as any,
      },
      { status: DeadLetterStatus.ARCHIVED }
    );

    this.logger.log('Archived old dead letter entries');
  }

  private isValidTopicName(name: string): boolean {
    return /^[a-z0-9._-]+$/.test(name) && name.length <= 249;
  }
}
