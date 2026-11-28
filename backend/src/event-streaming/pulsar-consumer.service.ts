import { Injectable, Logger, OnModuleInit, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Client as PulsarClient, Consumer, ConsumerConfig, Message, SubscriptionType, InitialPosition } from 'pulsar-client';

export interface PulsarSubscription {
  topic: string;
  subscriptionName: string;
  subscriptionType?: SubscriptionType;
  subscriptionInitialPosition?: InitialPosition;
  consumerName?: string;
}

export interface PulsarConsumerCallbacks {
  onMessage?: (msg: Message) => Promise<void>;
  onError?: (error: Error) => void;
  onReachedEndOfTopic?: () => void;
}

@Injectable()
export class PulsarConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PulsarConsumerService.name);
  private client: PulsarClient;
  private consumers: Map<string, Consumer> = new Map();
  private subscriptions: Map<string, PulsarSubscription> = new Map();
  private callbacks: Map<string, PulsarConsumerCallbacks> = new Map();
  private pausedSubscriptions = new Set<string>();
  private running = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    const serviceUrl = this.configService.get<string>('PULSAR_SERVICE_URL');
    if (!serviceUrl) {
      this.logger.log('Pulsar consumer is idle; set PULSAR_SERVICE_URL to enable it');
      return;
    }
    const authToken = this.configService.get<string>('PULSAR_AUTH_TOKEN');

    this.client = new PulsarClient({
      serviceUrl,
      authentication: authToken ? { token: authToken } : undefined,
      operationTimeoutSeconds: 30,
      connectionTimeoutMs: 10000,
      ioThreads: 2,
      messageListenerThreads: 4,
    });

    this.running = true;
    this.logger.log('Pulsar Consumer Service initialized');
  }

  async onModuleDestroy() {
    await this.disconnectAll();
    this.running = false;
  }

  async subscribe(subscription: PulsarSubscription, callbacks: PulsarConsumerCallbacks): Promise<void> {
    if (!this.client || !this.running) {
      throw new ServiceUnavailableException('Pulsar is not configured');
    }
    const key = `${subscription.subscriptionName}:${subscription.topic}`;

    if (this.consumers.has(key)) {
      this.logger.warn(`Consumer already exists for ${key}`);
      return;
    }

    const consumerConfig: ConsumerConfig = {
      topic: subscription.topic,
      subscription: subscription.subscriptionName,
      subscriptionType: subscription.subscriptionType || 'Shared',
      subscriptionInitialPosition: subscription.subscriptionInitialPosition || 'Latest',
      consumerName: subscription.consumerName || `indnetglobal-${subscription.topic}-${Date.now()}`,
      ackTimeoutMs: 30000,
      receiverQueueSize: 1000,
      receiverQueueSizeAcrossPartitions: 50000,
      maxPendingChunkedMessage: 10,
      cryptoKeyReader: undefined,
      schema: undefined,
    };

    const consumer = await this.client.subscribe(consumerConfig);

    this.consumers.set(key, consumer);
    this.subscriptions.set(key, subscription);
    this.callbacks.set(key, callbacks);

    // Start receiving messages
    this.receiveLoop(key, consumer, callbacks);

    this.logger.log(`Subscribed to ${subscription.topic} with subscription ${subscription.subscriptionName}`);
  }

  private async receiveLoop(key: string, consumer: Consumer, callbacks: PulsarConsumerCallbacks): Promise<void> {
    while (this.running && this.consumers.has(key)) {
      try {
        if (this.pausedSubscriptions.has(key)) {
          await new Promise(resolve => setTimeout(resolve, 250));
          continue;
        }
        const msg = await consumer.receive();

        if (callbacks.onMessage) {
          try {
            await callbacks.onMessage(msg);
            await consumer.acknowledge(msg);
          } catch (error) {
            this.logger.error(`Message handler error: ${error.message}`);
            if (callbacks.onError) {
              callbacks.onError(error);
            }
            await consumer.negativeAcknowledge(msg);
          }
        } else {
          await consumer.acknowledge(msg);
        }
      } catch (error) {
        if (error.message.includes('Receiver queue is full') ||
            error.message.includes('Connection closed') ||
            error.message.includes('Consumer closed')) {
          break;
        }
        this.logger.error(`Receive error: ${error.message}`);
        if (callbacks.onError) {
          callbacks.onError(error);
        }
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
  }

  async unsubscribe(subscriptionName: string, topic: string): Promise<void> {
    const key = `${subscriptionName}:${topic}`;
    const consumer = this.consumers.get(key);

    if (consumer) {
      await consumer.close();
      this.consumers.delete(key);
      this.subscriptions.delete(key);
      this.callbacks.delete(key);
      this.logger.log(`Unsubscribed from ${topic} with subscription ${subscriptionName}`);
    }
  }

  async pause(subscriptionName: string, topic?: string): Promise<void> {
    if (topic) {
      const key = `${subscriptionName}:${topic}`;
      if (this.consumers.has(key)) this.pausedSubscriptions.add(key);
    } else {
      for (const [key, consumer] of this.consumers) {
        if (key.startsWith(`${subscriptionName}:`)) {
          this.pausedSubscriptions.add(key);
        }
      }
    }
  }

  async resume(subscriptionName: string, topic?: string): Promise<void> {
    if (topic) {
      const key = `${subscriptionName}:${topic}`;
      this.pausedSubscriptions.delete(key);
    } else {
      for (const [key, consumer] of this.consumers) {
        if (key.startsWith(`${subscriptionName}:`)) {
          this.pausedSubscriptions.delete(key);
        }
      }
    }
  }

  async seek(subscriptionName: string, topic: string, messageId: string): Promise<void> {
    const key = `${subscriptionName}:${topic}`;
    const consumer = this.consumers.get(key);

    if (consumer) {
      // Pulsar doesn't have direct seek by messageId in the same way
      // Would need to use reader or other mechanisms
      this.logger.warn('Seek by messageId not directly supported in Pulsar consumer');
    }
  }

  async unsubscribeAll(subscriptionName: string): Promise<void> {
    for (const [key, consumer] of this.consumers) {
      if (key.startsWith(`${subscriptionName}:`)) {
        await consumer.close();
      }
    }

    // Clean up maps
    for (const key of this.consumers.keys()) {
      if (key.startsWith(`${subscriptionName}:`)) {
        this.consumers.delete(key);
        this.subscriptions.delete(key);
        this.callbacks.delete(key);
      }
    }
  }

  async getSubscriptionStats(subscriptionName: string): Promise<any> {
    // Would use Pulsar admin API
    return {};
  }

  async disconnectAll(): Promise<void> {
    for (const [key, consumer] of this.consumers) {
      try {
        await consumer.close();
        this.logger.log(`Closed Pulsar consumer: ${key}`);
      } catch (error) {
        this.logger.error(`Error closing consumer ${key}: ${error.message}`);
      }
    }

    this.consumers.clear();
    this.subscriptions.clear();
    this.callbacks.clear();

    try {
      await this.client?.close();
    } catch (error) {
      this.logger.error(`Error closing Pulsar client: ${error.message}`);
    }

    this.logger.log('All Pulsar consumers disconnected');
  }

  getConsumer(subscriptionName: string, topic: string): any {
    return this.consumers.get(`${subscriptionName}:${topic}`);
  }

  getActiveConsumers(): string[] {
    return Array.from(this.consumers.keys());
  }

  async healthCheck(): Promise<{ status: string; consumers: number }> {
    return {
      status: this.running ? 'healthy' : 'stopped',
      consumers: this.consumers.size,
    };
  }
}
