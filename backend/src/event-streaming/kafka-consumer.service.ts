import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Kafka, Consumer, EachMessagePayload, EachBatchPayload } from 'kafkajs';

export interface ConsumerSubscription {
  topic: string;
  fromBeginning?: boolean;
  groupId: string;
}

export interface ConsumerCallbacks {
  onMessage?: (payload: EachMessagePayload) => Promise<void>;
  onBatch?: (batch: EachBatchPayload) => Promise<void>;
  onError?: (error: Error) => void;
  onRebalance?: (event: { type: string; payload: any }) => void;
}

@Injectable()
export class KafkaConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaConsumerService.name);
  private kafka: Kafka;
  private consumers: Map<string, Consumer> = new Map();
  private subscriptions: Map<string, ConsumerSubscription> = new Map();
  private callbacks: Map<string, ConsumerCallbacks> = new Map();
  private running = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    const brokers = this.configService.get<string>('KAFKA_BROKERS', 'localhost:9092').split(',');

    this.kafka = new Kafka({
      clientId: this.configService.get<string>('KAFKA_CONSUMER_CLIENT_ID', 'indnetglobal-consumer'),
      brokers,
      retry: {
        initialRetryTime: 100,
        retries: 8,
      },
      connectionTimeout: 10000,
      sasl: this.configService.get('KAFKA_SASL_USERNAME') ? {
        mechanism: 'scram-sha-512',
        username: this.configService.get('KAFKA_SASL_USERNAME'),
        password: this.configService.get('KAFKA_SASL_PASSWORD'),
      } : undefined,
      ssl: this.configService.get('KAFKA_SSL') === 'true' ? {
        rejectUnauthorized: false,
      } : undefined,
    });

    this.running = true;
    this.logger.log('Kafka Consumer Service initialized');
  }

  async onModuleDestroy() {
    await this.disconnectAll();
    this.running = false;
  }

  async subscribe(subscription: ConsumerSubscription, callbacks: ConsumerCallbacks): Promise<void> {
    const key = `${subscription.groupId}:${subscription.topic}`;

    if (this.consumers.has(key)) {
      this.logger.warn(`Consumer already exists for ${key}`);
      return;
    }

    const consumer = this.kafka.consumer({
      groupId: subscription.groupId,
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
      maxBytesPerPartition: 1048576,
      maxBytes: 10485760,
      maxWaitTimeInMs: 100,
    });

    await consumer.connect();
    await consumer.subscribe({
      topic: subscription.topic,
      fromBeginning: subscription.fromBeginning || false,
    });

    this.consumers.set(key, consumer);
    this.subscriptions.set(key, subscription);
    this.callbacks.set(key, callbacks);

    await consumer.run({
      autoCommit: false,
      eachMessage: async (payload) => {
        await this.handleMessage(key, payload);
      },
      // eachBatch: async (payload) => {
      //   await this.handleBatch(key, payload);
      // },
    });

    this.logger.log(`Subscribed to ${subscription.topic} with group ${subscription.groupId}`);
  }

  async unsubscribe(groupId: string, topic: string): Promise<void> {
    const key = `${groupId}:${topic}`;
    const consumer = this.consumers.get(key);

    if (consumer) {
      await consumer.disconnect();
      this.consumers.delete(key);
      this.subscriptions.delete(key);
      this.callbacks.delete(key);
      this.logger.log(`Unsubscribed from ${topic} with group ${groupId}`);
    }
  }

  async pause(groupId: string, topic?: string): Promise<void> {
    if (topic) {
      const key = `${groupId}:${topic}`;
      const consumer = this.consumers.get(key);
      if (consumer) {
        await consumer.pause([{ topic: topic }]);
      }
    } else {
      // Pause all consumers for group
      for (const [key, consumer] of this.consumers) {
        if (key.startsWith(`${groupId}:`)) {
          const subscription = this.subscriptions.get(key);
          if (subscription) {
            await consumer.pause([{ topic: subscription.topic }]);
          }
        }
      }
    }
  }

  async resume(groupId: string, topic?: string): Promise<void> {
    if (topic) {
      const key = `${groupId}:${topic}`;
      const consumer = this.consumers.get(key);
      if (consumer) {
        await consumer.resume([{ topic: topic }]);
      }
    } else {
      for (const [key, consumer] of this.consumers) {
        if (key.startsWith(`${groupId}:`)) {
          const subscription = this.subscriptions.get(key);
          if (subscription) {
            await consumer.resume([{ topic: subscription.topic }]);
          }
        }
      }
    }
  }

  async seek(groupId: string, topic: string, partition: number, offset: string): Promise<void> {
    const key = `${groupId}:${topic}`;
    const consumer = this.consumers.get(key);

    if (consumer) {
      await consumer.seek({ topic, partition, offset });
    }
  }

  async getLag(groupId: string, topic?: string): Promise<{ topic: string; partition: number; lag: number }[]> {
    const admin = this.kafka.admin();
    await admin.connect();

    try {
      const groups = await admin.listGroups();
      const group = groups.groups.find(g => g.groupId === groupId);

      if (!group) return [];

      const offsets = await admin.fetchOffsets({
        groupId,
        topics: topic ? [topic] : undefined,
      });

      const topics = topic ? [topic] : offsets.map((item) => item.topic);
      const lag: Array<{ topic: string; partition: number; lag: number }> = [];
      for (const topicName of topics) {
        const currentOffsets = offsets.find((item) => item.topic === topicName)?.partitions ?? [];
        const highOffsets = await admin.fetchTopicOffsets(topicName);
        for (const current of currentOffsets) {
          const latest = highOffsets.find((item) => item.partition === current.partition);
          if (!latest || current.offset === '-1') continue;
          lag.push({
            topic: topicName,
            partition: current.partition,
            lag: Math.max(0, Number(latest.high) - Number(current.offset)),
          });
        }
      }
      return lag;
    } finally {
      await admin.disconnect();
    }
  }

  private async handleMessage(key: string, payload: any) {
    const callbacks = this.callbacks.get(key);

    if (callbacks?.onMessage) {
      try {
        await callbacks.onMessage(payload);
        const consumer = this.consumers.get(key);
        if (consumer) {
          await consumer.commitOffsets([{
            topic: payload.topic,
            partition: payload.partition,
            offset: (BigInt(payload.message.offset) + 1n).toString(),
          }]);
        }
      } catch (error) {
        this.logger.error(`Message handler error: ${error.message}`);
        if (callbacks.onError) {
          callbacks.onError(error);
        }
      }
    }

    // Emit event for metrics
    this.emitEventMetrics(payload);
  }

  private async handleBatch(key: string, payload: any) {
    const callbacks = this.callbacks.get(key);

    if (callbacks?.onBatch) {
      try {
        await callbacks.onBatch(payload);
      } catch (error) {
        this.logger.error(`Batch handler error: ${error.message}`);
        if (callbacks.onError) {
          callbacks.onError(error);
        }
      }
    }
  }

  private emitEventMetrics(payload: any) {
    // Emit metrics for monitoring
    this.eventEmitter.emit('kafka.message.processed', {
      topic: payload.topic,
      partition: payload.partition,
      offset: payload.message.offset,
      timestamp: Date.now(),
      keySize: payload.message.key?.length || 0,
      valueSize: payload.message.value?.length || 0,
    });
  }

  async disconnectAll(): Promise<void> {
    for (const [key, consumer] of this.consumers) {
      try {
        await consumer.disconnect();
        this.logger.log(`Disconnected consumer: ${key}`);
      } catch (error) {
        this.logger.error(`Error disconnecting consumer ${key}: ${error.message}`);
      }
    }

    this.consumers.clear();
    this.subscriptions.clear();
    this.callbacks.clear();
    this.logger.log('All Kafka consumers disconnected');
  }

  getConsumer(groupId: string, topic: string): any {
    return this.consumers.get(`${groupId}:${topic}`);
  }

  getActiveConsumers(): string[] {
    return Array.from(this.consumers.keys());
  }

  async getConsumerLag(groupId: string): Promise<{ topic: string; partition: number; lag: number }[]> {
    // This would use the Kafka Admin client to fetch consumer group offsets
    // and compare with topic end offsets
    return [];
  }

  async getConsumerGroupOffsets(groupId: string, topic?: string): Promise<any> {
    const admin = this.kafka.admin();
    await admin.connect();

    try {
      return await admin.fetchOffsets({
        groupId,
        topics: topic ? [topic] : undefined,
      });
    } finally {
      await admin.disconnect();
    }
  }

  async healthCheck(): Promise<{ status: string; consumers: number }> {
    return {
      status: this.running ? 'healthy' : 'stopped',
      consumers: this.consumers.size,
    };
  }
}
