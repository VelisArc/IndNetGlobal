import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, ProducerRecord, CompressionTypes, Partitioners } from 'kafkajs';

export interface SendParams {
  topic: string;
  messages: ProducerMessage[];
  acks?: number;
  timeout?: number;
}

export interface BatchSendParams {
  topic: string;
  messages: ProducerMessage[];
}

export interface ProducerMessage {
  key?: string;
  value: string;
  headers?: Record<string, string>;
  partition?: number;
  timestamp?: string;
}

export interface SendResult {
  partition: number;
  offset: string;
  timestamp: string;
}

@Injectable()
export class KafkaProducerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaProducerService.name);
  private kafka: Kafka;
  private producer: Producer;
  private connected = false;
  private connecting?: Promise<void>;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private shuttingDown = false;
  private sendQueue: Array<{ record: ProducerRecord; resolve: Function; reject: Function }> = [];
  private processing = false;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    try {
      await this.connect();
    } catch (error) {
      this.logger.warn(
        `Kafka is unavailable during startup; the API will continue and retry in the background: ${error instanceof Error ? error.message : String(error)}`,
      );
      this.scheduleReconnect();
    }
  }

  async onModuleDestroy() {
    this.shuttingDown = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    await this.disconnect();
  }

  async connect(): Promise<void> {
    if (this.connected) return;
    if (this.connecting) return this.connecting;

    const configuredBrokers = this.configService.get<string>('KAFKA_BROKERS');
    if (!configuredBrokers?.trim()) {
      this.logger.log('Kafka producer is idle; set KAFKA_BROKERS to enable it');
      return;
    }

    const brokers = configuredBrokers.split(',').map((broker) => broker.trim()).filter(Boolean);
    const clientId = this.configService.get<string>('KAFKA_CLIENT_ID', 'indnetglobal-producer');

    this.connecting = (async () => {
      this.kafka = new Kafka({
        clientId,
        brokers,
        retry: {
          initialRetryTime: 100,
          retries: 3,
        },
        connectionTimeout: Number(
          this.configService.get('KAFKA_CONNECTION_TIMEOUT_MS', '5000'),
        ),
        sasl: this.configService.get('KAFKA_SASL_USERNAME') ? {
          mechanism: 'scram-sha-512',
          username: this.configService.get('KAFKA_SASL_USERNAME'),
          password: this.configService.get('KAFKA_SASL_PASSWORD'),
        } : undefined,
        ssl: this.configService.get('KAFKA_SSL') === 'true' ? {
          rejectUnauthorized: false,
        } : undefined,
      });

      this.producer = this.kafka.producer({
        allowAutoTopicCreation: false,
        transactionTimeout: 30000,
        maxInFlightRequests: 5,
        idempotent: true,
        retry: {
          retries: 3,
          initialRetryTime: 100,
        },
      });

      try {
        await this.producer.connect();
      } catch (error) {
        await this.producer.disconnect().catch(() => undefined);
        this.producer = undefined;
        this.connected = false;
        throw error;
      }

      this.connected = true;
      this.logger.log(`Kafka Producer connected to ${brokers.join(',')}`);
      this.processQueue();
    })();

    try {
      await this.connecting;
    } finally {
      this.connecting = undefined;
    }
  }

  async disconnect(): Promise<void> {
    if (this.producer && this.connected) {
      await this.producer.disconnect();
      this.connected = false;
      this.logger.log('Kafka Producer disconnected');
    }
  }

  private scheduleReconnect(): void {
    if (this.shuttingDown || this.retryTimer || !this.configService.get<string>('KAFKA_BROKERS')?.trim()) {
      return;
    }

    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      void this.connect().catch((error) => {
        this.logger.warn(
          `Kafka reconnect failed; retrying in 30 seconds: ${error instanceof Error ? error.message : String(error)}`,
        );
        this.scheduleReconnect();
      });
    }, 30000);
    this.retryTimer.unref?.();
  }

  async send(params: SendParams): Promise<SendResult> {
    if (!this.connected) throw new Error('Producer not connected');

    const record: ProducerRecord = {
      topic: params.topic,
      messages: params.messages.map(m => ({
        key: m.key,
        value: m.value,
        headers: m.headers ? this.convertHeaders(m.headers) : undefined,
        partition: m.partition,
        timestamp: m.timestamp,
      })),
      compression: CompressionTypes.Snappy,
      acks: params.acks ?? 1,
      timeout: params.timeout ?? 30000,
    };

    const result = await this.producer.send(record);
    return {
      partition: result[0].partition,
      offset: result[0].baseOffset.toString(),
      timestamp: new Date().toISOString(),
    };
  }

  async sendBatch(params: BatchSendParams): Promise<void> {
    if (!this.connected) throw new Error('Producer not connected');

    const record: ProducerRecord = {
      topic: params.topic,
      messages: params.messages.map(m => ({
        key: m.key,
        value: m.value,
        headers: m.headers ? this.convertHeaders(m.headers) : undefined,
        partition: m.partition,
        timestamp: m.timestamp,
      })),
      compression: CompressionTypes.Snappy,
    };

    await this.producer.sendBatch(record);
  }

  async transactionalSend(records: ProducerRecord[]): Promise<void> {
    const transaction = await this.producer.transaction();

    try {
      for (const record of records) {
        await transaction.send(record);
      }
      await transaction.commit();
    } catch (error) {
      await transaction.abort();
      throw error;
    }
  }

  async sendWithPartitioner(
    topic: string,
    messages: ProducerMessage[],
    partitioner: (message: ProducerMessage, partitions: number) => number
  ): Promise<SendResult> {
    // Custom partitioner logic would be implemented here
    return this.send({ topic, messages });
  }

  private async processQueue(): Promise<void> {
    if (this.processing || this.sendQueue.length === 0) return;

    this.processing = true;

    while (this.sendQueue.length > 0) {
      const { record, resolve, reject } = this.sendQueue.shift()!;
      try {
        const result = await this.producer.send(record);
        resolve({
          partition: result[0].partition,
          offset: result[0].baseOffset.toString(),
        });
      } catch (error) {
        reject(error);
      }
    }

    this.processing = false;
  }

  enqueue(record: ProducerRecord): Promise<SendResult> {
    return new Promise((resolve, reject) => {
      this.sendQueue.push({ record, resolve, reject });
      if (!this.processing) this.processQueue();
    });
  }

  async getMetadata(topics?: string[]) {
    const admin = this.kafka.admin();
    await admin.connect();
    try {
      return await admin.fetchTopicMetadata({ topics });
    } finally {
      await admin.disconnect();
    }
  }

  async createTopics(topics: Array<{ topic: string; numPartitions: number; replicationFactor: number }>) {
    const admin = this.kafka.admin();
    await admin.connect();
    try {
      await admin.createTopics({
        topics: topics.map(t => ({
          topic: t.topic,
          numPartitions: t.numPartitions,
          replicationFactor: t.replicationFactor,
          configEntries: [],
        })),
        waitForLeaders: true,
      });
    } finally {
      await admin.disconnect();
    }
  }

  async deleteTopics(topics: string[]) {
    const admin = this.kafka.admin();
    await admin.connect();
    try {
      await admin.deleteTopics({ topics });
    } finally {
      await admin.disconnect();
    }
  }

  isConnected(): boolean {
    return this.connected;
  }

  getProducer(): Producer {
    return this.producer;
  }

  private convertHeaders(headers: Record<string, string>): Record<string, Buffer[]> {
    const result: Record<string, Buffer[]> = {};
    for (const [key, value] of Object.entries(headers)) {
      result[key] = [Buffer.from(value)];
    }
    return result;
  }

  async healthCheck(): Promise<{ status: string; latency: number }> {
    const start = Date.now();
    try {
      const metadata = await this.getMetadata();
      return {
        status: 'healthy',
        latency: Date.now() - start,
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        latency: Date.now() - start,
      };
    }
  }
}
