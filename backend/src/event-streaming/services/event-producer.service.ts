import { Injectable, Logger, OnModuleInit, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventStream } from '../entities/event-stream.entity';
import { EventSchema } from '../entities/event-schema.entity';
import { EventStreamType } from '../entities/event-stream.entity';
import { SchemaType } from '../entities/event-schema.entity';

export interface ProducerConfig {
  streamId: string;
  clientId?: string;
  acks?: 'all' | '1' | '0';
  retries?: number;
  batchSize?: number;
  lingerMs?: number;
  compressionType?: 'none' | 'gzip' | 'snappy' | 'lz4' | 'zstd';
  enableIdempotence?: boolean;
  transactionalId?: string;
}

export interface ProduceOptions {
  topic: string;
  key?: string | Buffer;
  value: any;
  headers?: Record<string, string>;
  partition?: number;
  timestamp?: Date;
}

export interface ProduceResult {
  topic: string;
  partition: number;
  offset: string;
  timestamp: Date;
}

export interface TransactionalProduceOptions {
  transactionalId: string;
  records: Array<ProduceOptions & { headers?: Record<string, string> }>;
}

@Injectable()
export class EventProducerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventProducerService.name);
  private producers = new Map<string, any>(); // KafkaJS producers or other clients
  private schemas = new Map<string, EventSchema>();

  constructor(
    @InjectRepository(EventStream)
    private readonly eventStreamRepo: Repository<EventStream>,
    @InjectRepository(EventSchema)
    private readonly eventSchemaRepo: Repository<EventSchema>,
  ) {}

  async onModuleInit(): Promise<void> {
    this.logger.log('EventProducerService initialized');
  }

  async onModuleDestroy(): Promise<void> {
    await this.closeAllProducers();
    this.logger.log('EventProducerService destroyed');
  }

  async createProducer(organizationId: string, config: ProducerConfig): Promise<string> {
    const stream = await this.eventStreamRepo.findOne({
      where: { id: config.streamId, organization_id: organizationId },
    });
    if (!stream) {
      throw new Error('Event stream not found');
    }

    if (stream.status !== 'active') {
      throw new Error('Event stream is not active');
    }

    const producerId = `${config.streamId}-${config.clientId || 'default'}`;

    // Create producer based on stream type
    const producer = await this.createProducerForStream(stream, config);
    this.producers.set(producerId, {
      producer,
      stream,
      config,
      connected: false,
    });

    // Connect producer
    await this.connectProducer(producerId);

    this.logger.log(`Created producer ${producerId} for stream ${stream.key}`);
    return producerId;
  }

  private async createProducerForStream(stream: EventStream, config: ProducerConfig): Promise<any> {
    switch (stream.type) {
      case EventStreamType.KAFKA:
        return this.createKafkaProducer(stream, config);
      case EventStreamType.PULSAR:
        return this.createPulsarProducer(stream, config);
      case EventStreamType.REDIS_STREAMS:
        return this.createRedisStreamsProducer(stream, config);
      case EventStreamType.AWS_KINESIS:
        return this.createKinesisProducer(stream, config);
      case EventStreamType.AWS_SQS:
        return this.createSqsProducer(stream, config);
      case EventStreamType.AZURE_EVENT_HUBS:
        return this.createEventHubsProducer(stream, config);
      case EventStreamType.GOOGLE_PUBSUB:
        return this.createPubSubProducer(stream, config);
      case EventStreamType.RABBITMQ:
        return this.createRabbitMQProducer(stream, config);
      case EventStreamType.NATS:
        return this.createNatsProducer(stream, config);
      case EventStreamType.HTTP_WEBHOOK:
        return this.createWebhookProducer(stream, config);
      case EventStreamType.IN_MEMORY:
        return this.createInMemoryProducer(stream, config);
      default:
        throw new Error(`Unsupported stream type: ${stream.type}`);
    }
  }

  private async createKafkaProducer(stream: EventStream, config: ProducerConfig): Promise<any> {
    // KafkaJS producer configuration
    const { Kafka } = await import('kafkajs');
    const kafka = new Kafka({
      clientId: config.clientId || `indnet-${stream.key}`,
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

    return kafka.producer({
      allowAutoTopicCreation: false,
      transactionTimeout: stream.producer_config?.transaction_timeout_ms || 30000,
      retry: {
        retries: config.retries ?? stream.producer_config?.retries ?? 3,
        initialRetryTime: stream.producer_config?.retry_backoff_ms ?? 100,
      },
    });
  }

  private async createPulsarProducer(stream: EventStream, config: ProducerConfig): Promise<any> {
    throw new ServiceUnavailableException('Pulsar event producers are not configured');
  }

  private async createRedisStreamsProducer(stream: EventStream, config: ProducerConfig): Promise<any> {
    throw new ServiceUnavailableException('Redis Streams event producers are not configured');
  }

  private async createKinesisProducer(stream: EventStream, config: ProducerConfig): Promise<any> {
    throw new ServiceUnavailableException('AWS Kinesis event producers are not configured');
  }

  private async createSqsProducer(stream: EventStream, config: ProducerConfig): Promise<any> {
    throw new ServiceUnavailableException('AWS SQS event producers are not configured');
  }

  private async createEventHubsProducer(stream: EventStream, config: ProducerConfig): Promise<any> {
    throw new ServiceUnavailableException('Azure Event Hubs producers are not configured');
  }

  private async createPubSubProducer(stream: EventStream, config: ProducerConfig): Promise<any> {
    throw new ServiceUnavailableException('Google Pub/Sub producers are not configured');
  }

  private async createRabbitMQProducer(stream: EventStream, config: ProducerConfig): Promise<any> {
    throw new ServiceUnavailableException('RabbitMQ producers are not configured');
  }

  private async createNatsProducer(stream: EventStream, config: ProducerConfig): Promise<any> {
    throw new ServiceUnavailableException('NATS producers are not configured');
  }

  private async createWebhookProducer(stream: EventStream, config: ProducerConfig): Promise<any> {
    // HTTP Webhook producer
    const axios = (await import('axios')).default;
    return {
      send: async (options: ProduceOptions) => {
        const response = await axios.post(stream.connection_config.webhook?.url || '', options.value, {
          headers: {
            'Content-Type': 'application/json',
            ...stream.connection_config.webhook?.headers,
            ...options.headers,
          },
          timeout: stream.connection_config.webhook?.timeout_ms || 30000,
        });
        return {
          topic: options.topic,
          partition: 0,
          offset: response.headers['x-request-id'] || Date.now().toString(),
          timestamp: new Date(),
        };
      },
      close: async () => {},
    };
  }

  private async createInMemoryProducer(stream: EventStream, config: ProducerConfig): Promise<any> {
    // In-memory producer for testing/development
    const queue: Array<{ options: ProduceOptions; resolve: (v: ProduceResult) => void; reject: (e: Error) => void }> = [];
    let processing = false;

    const processQueue = async () => {
      if (processing || queue.length === 0) return;
      processing = true;
      while (queue.length > 0) {
        const { options, resolve, reject } = queue.shift()!;
        try {
          // Simulate async processing
          await new Promise(r => setTimeout(r, 1));
          resolve({
            topic: options.topic,
            partition: 0,
            offset: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            timestamp: new Date(),
          });
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      }
      processing = false;
    };

    const send = (options: ProduceOptions) => new Promise<ProduceResult>((resolve, reject) => {
        queue.push({ options, resolve, reject });
        processQueue();
      });

    return {
      send,
      sendBatch: (records: ProduceOptions[]) => Promise.all(records.map(send)),
      close: async () => {},
    };
  }

  private async connectProducer(producerId: string): Promise<void> {
    const entry = this.producers.get(producerId);
    if (!entry || entry.connected) return;

    try {
      if (entry.producer.connect) {
        await entry.producer.connect();
      }
      entry.connected = true;
      this.logger.log(`Producer ${producerId} connected`);
    } catch (error) {
      this.logger.error(`Failed to connect producer ${producerId}`, error);
      throw error;
    }
  }

  async produce(producerId: string, options: ProduceOptions): Promise<ProduceResult> {
    const entry = this.producers.get(producerId);
    if (!entry) {
      throw new Error(`Producer ${producerId} not found`);
    }
    if (!entry.connected) {
      await this.connectProducer(producerId);
    }

    // Validate and serialize payload using schema if available
    let payload = options.value;
    if (options.headers?.['x-schema-id']) {
      const schema = await this.getSchema(options.headers['x-schema-id']);
      if (schema) {
        payload = this.serializePayload(payload, schema);
      }
    }

    const produceOptions = {
      topic: options.topic,
      key: options.key,
      value: payload,
      headers: options.headers,
      partition: options.partition,
      timestamp: options.timestamp?.getTime(),
    };

    try {
      let result: ProduceResult;
      if (entry.stream.type === EventStreamType.KAFKA) {
        const kafkaResult = await entry.producer.send({
          topic: options.topic,
          messages: [{
            key: options.key,
            value: payload,
            headers: options.headers ? Object.fromEntries(
              Object.entries(options.headers).map(([k, v]) => [k, Buffer.from(v)])
            ) : undefined,
            partition: options.partition,
            timestamp: options.timestamp?.toISOString(),
          }],
          acks: entry.config.acks || 'all',
        });
        result = {
          topic: options.topic,
          partition: kafkaResult[0].partition,
          offset: kafkaResult[0].baseOffset,
          timestamp: new Date(Number(kafkaResult[0].timestamp)),
        };
      } else if (entry.stream.type === EventStreamType.HTTP_WEBHOOK) {
        result = await entry.producer.send(produceOptions);
      } else if (entry.stream.type === EventStreamType.IN_MEMORY) {
        result = await entry.producer.send(produceOptions);
      } else {
        // Generic producer interface
        result = await entry.producer.send?.(produceOptions) || {
          topic: options.topic,
          partition: 0,
          offset: `${Date.now()}`,
          timestamp: new Date(),
        };
      }

      this.logger.debug(`Produced to ${options.topic}[${result.partition}]@${result.offset}`);
      return result;
    } catch (error) {
      this.logger.error(`Failed to produce to ${options.topic}`, error);
      throw error;
    }
  }

  async produceBatch(producerId: string, records: ProduceOptions[]): Promise<ProduceResult[]> {
    const entry = this.producers.get(producerId);
    if (!entry) {
      throw new Error(`Producer ${producerId} not found`);
    }
    if (!entry.connected) {
      await this.connectProducer(producerId);
    }

    // For Kafka, use batch send
    if (entry.stream.type === EventStreamType.KAFKA && entry.producer.sendBatch) {
      const messages = records.map(r => ({
        topic: r.topic,
        messages: [{
          key: r.key,
          value: r.value,
          headers: r.headers ? Object.fromEntries(
            Object.entries(r.headers).map(([k, v]) => [k, Buffer.from(v)])
          ) : undefined,
          partition: r.partition,
          timestamp: r.timestamp?.toISOString(),
        }],
      }));

      const results = await entry.producer.sendBatch(messages, {
        acks: entry.config.acks || 'all',
      });

      return results.flatMap((r, i) => r.map((mr: any) => ({
        topic: records[i].topic,
        partition: mr.partition,
        offset: mr.baseOffset,
        timestamp: new Date(Number(mr.timestamp)),
      })));
    }

    // Fallback to sequential
    return Promise.all(records.map(r => this.produce(producerId, r)));
  }

  async beginTransaction(producerId: string): Promise<string> {
    const entry = this.producers.get(producerId);
    if (!entry || entry.stream.type !== EventStreamType.KAFKA) {
      throw new Error('Transactions only supported for Kafka streams');
    }

    const transaction = await entry.producer.transaction();
    const transactionId = `txn-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.producers.set(`${producerId}-${transactionId}`, { ...entry, transaction, inTransaction: true });
    return transactionId;
  }

  async sendInTransaction(producerId: string, transactionId: string, options: ProduceOptions): Promise<void> {
    const entry = this.producers.get(`${producerId}-${transactionId}`);
    if (!entry || !entry.transaction) {
      throw new Error('Transaction not found');
    }

    await entry.transaction.send({
      topic: options.topic,
      messages: [{
        key: options.key,
        value: options.value,
        headers: options.headers ? Object.fromEntries(
          Object.entries(options.headers).map(([k, v]) => [k, Buffer.from(v)])
        ) : undefined,
        partition: options.partition,
        timestamp: options.timestamp?.toISOString(),
      }],
    });
  }

  async commitTransaction(producerId: string, transactionId: string): Promise<void> {
    const entry = this.producers.get(`${producerId}-${transactionId}`);
    if (!entry || !entry.transaction) {
      throw new Error('Transaction not found');
    }

    await entry.transaction.commit();
    this.producers.delete(`${producerId}-${transactionId}`);
  }

  async abortTransaction(producerId: string, transactionId: string): Promise<void> {
    const entry = this.producers.get(`${producerId}-${transactionId}`);
    if (!entry || !entry.transaction) {
      throw new Error('Transaction not found');
    }

    await entry.transaction.abort();
    this.producers.delete(`${producerId}-${transactionId}`);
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

  private serializePayload(payload: any, schema: EventSchema): any {
    // Serialize based on schema type
    switch (schema.type) {
      case SchemaType.AVRO:
        // Would use avsc library for Avro serialization
        return JSON.stringify(payload);
      case SchemaType.PROTOBUF:
        // Would use protobufjs for Protobuf serialization
        return JSON.stringify(payload);
      case SchemaType.JSON_SCHEMA:
      default:
        return JSON.stringify(payload);
    }
  }

  async closeProducer(producerId: string): Promise<void> {
    const entry = this.producers.get(producerId);
    if (!entry) return;

    try {
      if (entry.producer.disconnect) {
        await entry.producer.disconnect();
      } else if (entry.producer.close) {
        await entry.producer.close();
      }
      entry.connected = false;
      this.producers.delete(producerId);
      this.logger.log(`Closed producer ${producerId}`);
    } catch (error) {
      this.logger.error(`Error closing producer ${producerId}`, error);
    }
  }

  async closeAllProducers(): Promise<void> {
    for (const producerId of this.producers.keys()) {
      await this.closeProducer(producerId);
    }
  }

  getActiveProducers(): string[] {
    return Array.from(this.producers.keys());
  }

  isProducerConnected(producerId: string): boolean {
    const entry = this.producers.get(producerId);
    return entry?.connected ?? false;
  }
}
