import { Injectable, Logger, OnModuleInit, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EventStream } from '../entities/event-stream.entity';
import { EventSubscription } from '../entities/event-subscription.entity';
import { EventSchema } from '../entities/event-schema.entity';
import { EventProcessingLog } from '../entities/event-processing-log.entity';
import { EventStreamType } from '../entities/event-stream.entity';
import { SubscriptionStatus } from '../entities/event-subscription.entity';
import { EventProcessingStatus, EventProcessingStage } from '../entities/event-processing-log.entity';
import { SchemaType } from '../entities/event-schema.entity';

export interface ConsumerConfig {
  subscriptionId: string;
  workerId?: string;
  handler: EventHandler;
  concurrency?: number;
}

export interface EventHandler {
  (event: ConsumedEvent, context: HandlerContext): Promise<void>;
}

export interface ConsumedEvent {
  id: string;
  topic: string;
  partition: number;
  offset: string;
  timestamp: Date;
  key?: string | Buffer;
  value: any;
  headers?: Record<string, string>;
  schemaId?: string;
  schemaVersion?: number;
}

export interface HandlerContext {
  subscription: EventSubscription;
  stream: EventStream;
  retryCount: number;
  maxRetries: number;
  abortSignal: AbortSignal;
  commit: () => Promise<void>;
  checkpoint: () => Promise<void>;
  deadLetter: (error: Error) => Promise<void>;
  metrics: {
    incrementCounter: (name: string, labels?: Record<string, string>) => void;
    recordHistogram: (name: string, value: number, labels?: Record<string, string>) => void;
    setGauge: (name: string, value: number, labels?: Record<string, string>) => void;
  };
}

export interface ConsumerMetrics {
  eventsProcessed: number;
  eventsFailed: number;
  eventsRetried: number;
  eventsDeadLettered: number;
  avgProcessingTimeMs: number;
  processingTime?: number;
  currentLag: number;
  throughputEps: number;
}

@Injectable()
export class EventConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventConsumerService.name);
  private consumers = new Map<string, ConsumerInstance>();
  private schemas = new Map<string, EventSchema>();

  constructor(
    @InjectRepository(EventStream)
    private readonly eventStreamRepo: Repository<EventStream>,
    @InjectRepository(EventSubscription)
    private readonly eventSubscriptionRepo: Repository<EventSubscription>,
    @InjectRepository(EventSchema)
    private readonly eventSchemaRepo: Repository<EventSchema>,
    @InjectRepository(EventProcessingLog)
    private readonly eventProcessingLogRepo: Repository<EventProcessingLog>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit(): Promise<void> {
    this.logger.log('EventConsumerService initialized');
  }

  async onModuleDestroy(): Promise<void> {
    await this.stopAllConsumers();
    this.logger.log('EventConsumerService destroyed');
  }

  async startConsumer(organizationId: string, config: ConsumerConfig): Promise<string> {
    const subscription = await this.eventSubscriptionRepo.findOne({
      where: { id: config.subscriptionId, organizationId },
      relations: ['event_stream'],
    });
    if (!subscription) {
      throw new Error('Subscription not found');
    }

    if (subscription.status !== SubscriptionStatus.ACTIVE) {
      throw new Error('Subscription is not active');
    }

    const stream = subscription.event_stream;
    const consumerId = `${config.subscriptionId}-${config.workerId || 'worker-1'}`;

    // Create consumer based on stream type
    const consumer = await this.createConsumerForStream(stream, subscription, config);
    const instance: ConsumerInstance = {
      consumer,
      subscription,
      stream,
      config,
      running: false,
      metrics: {
        eventsProcessed: 0,
        eventsFailed: 0,
        eventsRetried: 0,
        eventsDeadLettered: 0,
        avgProcessingTimeMs: 0,
        currentLag: 0,
        throughputEps: 0,
      },
      lastMetricsUpdate: Date.now(),
      lastMetricsEventCount: 0,
    };

    this.consumers.set(consumerId, instance);

    // Start consuming
    await this.runConsumer(consumerId);

    this.logger.log(`Started consumer ${consumerId} for subscription ${subscription.subscriberName}`);
    return consumerId;
  }

  private async createConsumerForStream(
    stream: EventStream,
    subscription: EventSubscription,
    config: ConsumerConfig,
  ): Promise<any> {
    switch (stream.type) {
      case EventStreamType.KAFKA:
        return this.createKafkaConsumer(stream, subscription, config);
      case EventStreamType.PULSAR:
        return this.createPulsarConsumer(stream, subscription, config);
      case EventStreamType.REDIS_STREAMS:
        return this.createRedisStreamsConsumer(stream, subscription, config);
      case EventStreamType.AWS_KINESIS:
        return this.createKinesisConsumer(stream, subscription, config);
      case EventStreamType.AWS_SQS:
        return this.createSqsConsumer(stream, subscription, config);
      case EventStreamType.AZURE_EVENT_HUBS:
        return this.createEventHubsConsumer(stream, subscription, config);
      case EventStreamType.GOOGLE_PUBSUB:
        return this.createPubSubConsumer(stream, subscription, config);
      case EventStreamType.RABBITMQ:
        return this.createRabbitMQConsumer(stream, subscription, config);
      case EventStreamType.NATS:
        return this.createNatsConsumer(stream, subscription, config);
      case EventStreamType.WEBSOCKET:
        return this.createWebSocketConsumer(stream, subscription, config);
      case EventStreamType.SERVER_SENT_EVENTS:
        return this.createSSEConsumer(stream, subscription, config);
      case EventStreamType.IN_MEMORY:
        return this.createInMemoryConsumer(stream, subscription, config);
      default:
        throw new Error(`Unsupported stream type for consumption: ${stream.type}`);
    }
  }

  private async createKafkaConsumer(
    stream: EventStream,
    subscription: EventSubscription,
    config: ConsumerConfig,
  ): Promise<any> {
    const { Kafka } = await import('kafkajs');
    const kafka = new Kafka({
      clientId: `indnet-consumer-${subscription.consumerGroup || subscription.id}`,
      brokers: stream.connection_config.brokers || ['localhost:9092'],
      ssl: stream.connection_config.ssl?.enabled ? {
        ca: stream.connection_config.ssl.ca_cert,
        cert: stream.connection_config.ssl.client_cert,
        key: stream.connection_config.ssl.client_key,
      } : undefined,
      sasl: stream.connection_config.sasl ? {
        mechanism: stream.connection_config.sasl.mechanism,
        username: stream.connection_config.sasl.username,
        password: stream.connection_config.sasl.password,
      } as any : undefined,
    });

    const consumer = kafka.consumer({
      groupId: subscription.consumerGroup || `indnet-${subscription.id}`,
      sessionTimeout: stream.consumer_config?.session_timeout_ms || 30000,
      heartbeatInterval: stream.consumer_config?.heartbeat_interval_ms || 3000,
      maxBytesPerPartition: stream.consumer_config?.max_bytes_per_partition || 1048576,
      maxWaitTimeInMs: stream.consumer_config?.fetch_max_wait_ms || 500,
      minBytes: stream.consumer_config?.fetch_min_bytes || 1,
    });

    // Subscribe to topics
    const topics = subscription.filter_config?.topics || [stream.connection_config.topic];
    const topicPatterns = subscription.filter_config?.topic_patterns || [];

    for (const topic of topics) {
      await consumer.subscribe({ topic, fromBeginning: false });
    }

    for (const pattern of topicPatterns) {
      // KafkaJS doesn't support pattern subscription directly, would need admin client
      this.logger.warn(`Pattern subscription not fully supported for Kafka: ${pattern}`);
    }

    return consumer;
  }

  private async createPulsarConsumer(stream: EventStream, subscription: EventSubscription, config: ConsumerConfig): Promise<any> {
    throw new ServiceUnavailableException('Pulsar event consumers are not configured');
  }

  private async createRedisStreamsConsumer(stream: EventStream, subscription: EventSubscription, config: ConsumerConfig): Promise<any> {
    throw new ServiceUnavailableException('Redis Streams event consumers are not configured');
  }

  private async createKinesisConsumer(stream: EventStream, subscription: EventSubscription, config: ConsumerConfig): Promise<any> {
    throw new ServiceUnavailableException('AWS Kinesis event consumers are not configured');
  }

  private async createSqsConsumer(stream: EventStream, subscription: EventSubscription, config: ConsumerConfig): Promise<any> {
    throw new ServiceUnavailableException('AWS SQS event consumers are not configured');
  }

  private async createEventHubsConsumer(stream: EventStream, subscription: EventSubscription, config: ConsumerConfig): Promise<any> {
    throw new ServiceUnavailableException('Azure Event Hubs consumers are not configured');
  }

  private async createPubSubConsumer(stream: EventStream, subscription: EventSubscription, config: ConsumerConfig): Promise<any> {
    throw new ServiceUnavailableException('Google Pub/Sub consumers are not configured');
  }

  private async createRabbitMQConsumer(stream: EventStream, subscription: EventSubscription, config: ConsumerConfig): Promise<any> {
    throw new ServiceUnavailableException('RabbitMQ consumers are not configured');
  }

  private async createNatsConsumer(stream: EventStream, subscription: EventSubscription, config: ConsumerConfig): Promise<any> {
    throw new ServiceUnavailableException('NATS consumers are not configured');
  }

  private async createWebSocketConsumer(stream: EventStream, subscription: EventSubscription, config: ConsumerConfig): Promise<any> {
    throw new ServiceUnavailableException('WebSocket event consumers are not configured');
  }

  private async createSSEConsumer(stream: EventStream, subscription: EventSubscription, config: ConsumerConfig): Promise<any> {
    throw new ServiceUnavailableException('Server-sent event consumers are not configured');
  }

  private async createInMemoryConsumer(stream: EventStream, subscription: EventSubscription, config: ConsumerConfig): Promise<any> {
    // In-memory consumer for testing
    const queue: ConsumedEvent[] = [];
    let running = false;

    return {
      enqueue: (event: ConsumedEvent) => queue.push(event),
      run: async (handler: (event: ConsumedEvent) => Promise<void>) => {
        running = true;
        while (running) {
          if (queue.length > 0) {
            const event = queue.shift()!;
            await handler(event);
          } else {
            await new Promise(r => setTimeout(r, 100));
          }
        }
      },
      stop: () => { running = false; },
    };
  }

  private async runConsumer(consumerId: string): Promise<void> {
    const instance = this.consumers.get(consumerId);
    if (!instance || instance.running) return;

    instance.running = true;
    const { consumer, subscription, stream, config } = instance;

    try {
      if (stream.type === EventStreamType.KAFKA) {
        await this.runKafkaConsumer(consumerId, instance);
      } else if (stream.type === EventStreamType.IN_MEMORY) {
        await this.runInMemoryConsumer(consumerId, instance);
      } else {
        // Generic consumer runner
        await this.runGenericConsumer(consumerId, instance);
      }
    } catch (error) {
      this.logger.error(`Consumer ${consumerId} error`, error);
      instance.running = false;
      throw error;
    }
  }

  private async runKafkaConsumer(consumerId: string, instance: ConsumerInstance): Promise<void> {
    const { consumer, subscription, stream, config, metrics } = instance;

    await consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        if (!instance.running) return;

        const startTime = Date.now();
        const event: ConsumedEvent = {
          id: `${topic}-${partition}-${message.offset}`,
          topic,
          partition,
          offset: message.offset,
          timestamp: message.timestamp ? new Date(Number(message.timestamp)) : new Date(),
          key: message.key?.toString(),
          value: message.value ? JSON.parse(message.value.toString()) : null,
          headers: message.headers ? Object.fromEntries(
            Object.entries(message.headers).map(([k, v]) => [k, v?.toString() || ''])
          ) : undefined,
          schemaId: message.headers?.['x-schema-id']?.toString(),
          schemaVersion: message.headers?.['x-schema-version'] ? parseInt(message.headers['x-schema-version'].toString()) : undefined,
        };

        await this.processEvent(consumerId, event, startTime);
      },
    });
  }

  private async runInMemoryConsumer(consumerId: string, instance: ConsumerInstance): Promise<void> {
    const { consumer, config } = instance;
    await consumer.run(config.handler as any);
  }

  private async runGenericConsumer(consumerId: string, instance: ConsumerInstance): Promise<void> {
    // Placeholder for other consumer types
    this.logger.warn(`Generic consumer runner not implemented for ${instance.stream.type}`);
  }

  private async processEvent(consumerId: string, event: ConsumedEvent, startTime: number): Promise<void> {
    const instance = this.consumers.get(consumerId);
    if (!instance) return;

    const { subscription, stream, config, metrics } = instance;
    const handler = config.handler;

    // Create abort signal for timeout
    const abortController = new AbortController();
    const timeoutMs = subscription.handler_config?.timeout_ms || 30000;
    const timeoutId = setTimeout(() => abortController.abort(), timeoutMs);

    const context: HandlerContext = {
      subscription,
      stream,
      retryCount: 0,
      maxRetries: subscription.handler_config?.retry_policy?.max_attempts || 3,
      abortSignal: abortController.signal,
      commit: async () => {
        // For Kafka, commit offset
        if (stream.type === EventStreamType.KAFKA && instance.consumer?.commitOffsets) {
          await instance.consumer.commitOffsets([
            { topic: event.topic, partition: event.partition, offset: (BigInt(event.offset) + 1n).toString() },
          ]);
        }
      },
      checkpoint: async () => {
        // Update checkpoint
        await this.updateCheckpoint(subscription.id, event);
      },
      deadLetter: async (error: Error) => {
        await this.sendToDeadLetter(subscription, event, error);
      },
      metrics: {
        incrementCounter: (name: string, labels?: Record<string, string>) => {
          this.recordMetric(subscription.id, name, 1, labels);
        },
        recordHistogram: (name: string, value: number, labels?: Record<string, string>) => {
          this.recordMetric(subscription.id, name, value, labels);
        },
        setGauge: (name: string, value: number, labels?: Record<string, string>) => {
          this.recordMetric(subscription.id, name, value, labels);
        },
      },
    };

    let lastError: Error | null = null;
    let retryCount = 0;
    const maxRetries = context.maxRetries;

    while (retryCount <= maxRetries) {
      try {
        // Deserialize with schema if available
        let payload = event.value;
        if (event.schemaId) {
          const schema = await this.getSchema(event.schemaId);
          if (schema) {
            payload = this.deserializePayload(payload, schema);
          }
        }

        // Process event
        await handler({ ...event, value: payload }, context);

        // Success
        const processingTime = Date.now() - startTime;
        this.updateMetrics(consumerId, {
          eventsProcessed: 1,
          processingTime,
        });

        await this.logProcessing(subscription.organizationId, {
          event_stream_id: stream.id,
          subscription_id: subscription.id,
          event_id: event.id,
          correlation_id: event.headers?.['correlation-id'],
          causation_id: event.headers?.['causation-id'],
          topic: event.topic,
          partition: event.partition,
          offset: event.offset,
          event_key: event.key?.toString(),
          event_headers: event.headers,
          event_payload: JSON.stringify(event.value),
          parsed_payload: payload,
          schema_id: event.schemaId,
          schema_version: event.schemaVersion,
          status: EventProcessingStatus.SUCCESS,
          stage: EventProcessingStage.COMPLETED,
          attempt_number: retryCount + 1,
          processing_time_ms: processingTime,
        });

        return;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        retryCount++;

        if (retryCount <= maxRetries) {
          this.updateMetrics(consumerId, { eventsRetried: 1 });

          await this.logProcessing(subscription.organizationId, {
            event_stream_id: stream.id,
            subscription_id: subscription.id,
            event_id: event.id,
            correlation_id: event.headers?.['correlation-id'],
            causation_id: event.headers?.['causation-id'],
            topic: event.topic,
            partition: event.partition,
            offset: event.offset,
            event_key: event.key?.toString(),
            event_headers: event.headers,
            event_payload: JSON.stringify(event.value),
            parsed_payload: event.value,
            schema_id: event.schemaId,
            schema_version: event.schemaVersion,
            status: EventProcessingStatus.RETRYING,
            stage: EventProcessingStage.PROCESSED,
            attempt_number: retryCount,
            error_message: lastError.message,
            error_details: { code: lastError.name, stack: lastError.stack, retryable: true },
          });

          // Exponential backoff
          const backoff = Math.min(
            (subscription.handler_config?.retry_policy?.initial_backoff_ms || 1000) *
            Math.pow(subscription.handler_config?.retry_policy?.backoff_multiplier || 2, retryCount - 1),
            subscription.handler_config?.retry_policy?.max_backoff_ms || 300000,
          );
          await new Promise(r => setTimeout(r, backoff));
        }
      }
    }

    // All retries exhausted
    clearTimeout(timeoutId);

    this.updateMetrics(consumerId, { eventsFailed: 1 });

    await this.logProcessing(subscription.organizationId, {
      event_stream_id: stream.id,
      subscription_id: subscription.id,
      event_id: event.id,
      correlation_id: event.headers?.['correlation-id'],
      causation_id: event.headers?.['causation-id'],
      topic: event.topic,
      partition: event.partition,
      offset: event.offset,
      event_key: event.key?.toString(),
      event_headers: event.headers,
      event_payload: JSON.stringify(event.value),
      parsed_payload: event.value,
      schema_id: event.schemaId,
      schema_version: event.schemaVersion,
      status: EventProcessingStatus.FAILED,
      stage: EventProcessingStage.PROCESSED,
      attempt_number: retryCount,
      error_message: lastError?.message,
      error_details: { code: lastError?.name, stack: lastError?.stack, retryable: false },
    });

    // Send to dead letter queue
    if (subscription.handler_config?.fallback_handler) {
      try {
        // Call fallback handler
        this.logger.log(`Calling fallback handler for event ${event.id}`);
      } catch (fallbackError) {
        this.logger.error('Fallback handler failed', fallbackError);
      }
    }

    if (stream.dead_letter_config?.enabled) {
      await this.sendToDeadLetter(subscription, event, lastError!);
    }

    throw lastError;
  }

  private async sendToDeadLetter(subscription: EventSubscription, event: ConsumedEvent, error: Error): Promise<void> {
    this.logger.warn(`Sending event ${event.id} to dead letter queue`);

    // Update subscription metrics
    await this.updateSubscriptionMetrics(subscription.id, { eventsDeadLettered: 1 });

    await this.logProcessing(subscription.organizationId, {
      event_stream_id: subscription.event_stream_id,
      subscription_id: subscription.id,
      event_id: event.id,
      correlation_id: event.headers?.['correlation-id'],
      causation_id: event.headers?.['causation-id'],
      topic: event.topic,
      partition: event.partition,
      offset: event.offset,
      event_key: event.key?.toString(),
      event_headers: event.headers,
      event_payload: JSON.stringify(event.value),
      status: EventProcessingStatus.DEAD_LETTERED,
      stage: EventProcessingStage.COMPLETED,
      error_message: error.message,
      error_details: { code: error.name, stack: error.stack, retryable: false },
    });
  }

  private async logProcessing(organizationId: string, data: Partial<EventProcessingLog>): Promise<void> {
    const log = this.eventProcessingLogRepo.create({
      organization_id: organizationId,
      ...data,
    } as EventProcessingLog);
    await this.eventProcessingLogRepo.save(log);
  }

  private async updateCheckpoint(subscriptionId: string, event: ConsumedEvent): Promise<void> {
    await this.eventSubscriptionRepo.update(subscriptionId, {
      lastProcessedAt: new Date(),
    });
  }

  private async getSchema(schemaId: string): Promise<EventSchema | null> {
    if (this.schemas.has(schemaId)) {
      return this.schemas.get(schemaId)!;
    }

    const schema = await this.eventSchemaRepo.findOneBy({ id: schemaId });
    if (schema) {
      this.schemas.set(schemaId, schema);
    }
    return schema || null;
  }

  private deserializePayload(payload: any, schema: EventSchema): any {
    switch (schema.type) {
      case SchemaType.AVRO:
        // Would use avsc for Avro deserialization
        return typeof payload === 'string' ? JSON.parse(payload) : payload;
      case SchemaType.PROTOBUF:
        // Would use protobufjs for Protobuf deserialization
        return typeof payload === 'string' ? JSON.parse(payload) : payload;
      case SchemaType.JSON_SCHEMA:
      default:
        return typeof payload === 'string' ? JSON.parse(payload) : payload;
    }
  }

  private updateMetrics(consumerId: string, updates: Partial<ConsumerMetrics>): void {
    const instance = this.consumers.get(consumerId);
    if (!instance) return;

    const metrics = instance.metrics;
    if (updates.eventsProcessed) metrics.eventsProcessed += updates.eventsProcessed;
    if (updates.eventsFailed) metrics.eventsFailed += updates.eventsFailed;
    if (updates.eventsRetried) metrics.eventsRetried += updates.eventsRetried;
    if (updates.eventsDeadLettered) metrics.eventsDeadLettered += updates.eventsDeadLettered;
    if (updates.processingTime !== undefined) {
      const total = metrics.eventsProcessed + metrics.eventsFailed;
      if (total > 0) {
        metrics.avgProcessingTimeMs = (metrics.avgProcessingTimeMs * (total - 1) + updates.processingTime) / total;
      }
    }

    // Update throughput
    const now = Date.now();
    const elapsed = (now - instance.lastMetricsUpdate) / 1000;
    if (elapsed >= 10) {
      const processedSinceUpdate = metrics.eventsProcessed - instance.lastMetricsEventCount;
      metrics.throughputEps = processedSinceUpdate / elapsed;
      instance.lastMetricsUpdate = now;
      instance.lastMetricsEventCount = metrics.eventsProcessed;
    }

    // Persist metrics periodically
    if (metrics.eventsProcessed % 100 === 0) {
      void this.updateSubscriptionMetrics(instance.subscription.id, metrics).catch((error) => {
        this.logger.error(`Failed to persist consumer metrics: ${error.message}`);
      });
    }
  }

  private async updateSubscriptionMetrics(subscriptionId: string, metrics: Partial<ConsumerMetrics>): Promise<void> {
    await this.eventSubscriptionRepo.update(
      { id: subscriptionId },
      {
        processedCount: String(metrics.eventsProcessed || 0),
        errorCount: String(metrics.eventsFailed || 0),
        lastProcessedAt: new Date(),
      },
    );
  }

  private recordMetric(subscriptionId: string, name: string, value: number, labels?: Record<string, string>): void {
    // In a real implementation, this would send to a metrics system
    this.logger.debug(`Metric: ${name}=${value}`, { subscriptionId, labels });
  }

  async stopConsumer(consumerId: string): Promise<void> {
    const instance = this.consumers.get(consumerId);
    if (!instance) return;

    instance.running = false;

    try {
      if (instance.consumer?.stop) {
        await instance.consumer.stop();
      } else if (instance.consumer?.disconnect) {
        await instance.consumer.disconnect();
      } else if (instance.consumer?.close) {
        await instance.consumer.close();
      }
    } catch (error) {
      this.logger.error(`Error stopping consumer ${consumerId}`, error);
    }

    this.consumers.delete(consumerId);
    this.logger.log(`Stopped consumer ${consumerId}`);
  }

  async stopAllConsumers(): Promise<void> {
    for (const consumerId of this.consumers.keys()) {
      await this.stopConsumer(consumerId);
    }
  }

  getConsumerMetrics(consumerId: string): ConsumerMetrics | null {
    const instance = this.consumers.get(consumerId);
    return instance?.metrics || null;
  }

  getActiveConsumers(): string[] {
    return Array.from(this.consumers.keys());
  }

  isConsumerRunning(consumerId: string): boolean {
    return this.consumers.get(consumerId)?.running ?? false;
  }

  async pauseConsumer(consumerId: string): Promise<void> {
    const instance = this.consumers.get(consumerId);
    if (!instance) return;

    instance.running = false;
    if (instance.consumer?.pause) {
      instance.consumer.pause();
    }
    await this.eventSubscriptionRepo.update(instance.subscription.id, {
      status: SubscriptionStatus.PAUSED,
    });
  }

  async resumeConsumer(consumerId: string): Promise<void> {
    const instance = this.consumers.get(consumerId);
    if (!instance) return;

    if (instance.consumer?.resume) {
      instance.consumer.resume();
    }
    instance.running = true;
    await this.eventSubscriptionRepo.update(instance.subscription.id, {
      status: SubscriptionStatus.ACTIVE,
    });
    await this.runConsumer(consumerId);
  }
}

interface ConsumerInstance {
  consumer: any;
  subscription: EventSubscription;
  stream: EventStream;
  config: ConsumerConfig;
  running: boolean;
  metrics: ConsumerMetrics;
  lastMetricsUpdate: number;
  lastMetricsEventCount: number;
}
