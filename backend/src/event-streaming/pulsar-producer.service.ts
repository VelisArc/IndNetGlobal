import { Injectable, Logger, OnModuleInit, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client as PulsarClient, Producer, ProducerMessage, CompressionType } from 'pulsar-client';

export interface PulsarSendParams {
  topic: string;
  messages: PulsarMessage[];
  batchingEnabled?: boolean;
  batchingMaxMessages?: number;
  batchingMaxPublishDelayMs?: number;
}

export interface PulsarMessage {
  key?: string;
  value: string;
  properties?: Record<string, string>;
  partitionKey?: string;
  eventTime?: number;
  replicationClusters?: string[];
}

export interface PulsarSendResult {
  messageId: string;
  partition?: number;
  timestamp: number;
}

@Injectable()
export class PulsarProducerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PulsarProducerService.name);
  private client: PulsarClient;
  private producers: Map<string, Producer> = new Map();
  private connected = false;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    await this.connect();
  }

  async onModuleDestroy() {
    await this.disconnect();
  }

  async connect(): Promise<void> {
    if (this.connected) return;

    const serviceUrl = this.configService.get<string>('PULSAR_SERVICE_URL');
    if (!serviceUrl) {
      this.logger.log('Pulsar producer is idle; set PULSAR_SERVICE_URL to enable it');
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

    this.connected = true;
    this.logger.log(`Pulsar Producer connected to ${serviceUrl}`);
  }

  async disconnect(): Promise<void> {
    for (const [topic, producer] of this.producers) {
      try {
        await producer.close();
        this.logger.log(`Closed Pulsar producer for ${topic}`);
      } catch (error) {
        this.logger.error(`Error closing producer for ${topic}: ${error.message}`);
      }
    }
    this.producers.clear();

    try {
      await this.client?.close();
    } catch (error) {
      this.logger.error(`Error closing Pulsar client: ${error.message}`);
    }

    this.connected = false;
    this.logger.log('Pulsar Producer disconnected');
  }

  private async getOrCreateProducer(topic: string, options?: {
    batchingEnabled?: boolean;
    batchingMaxMessages?: number;
    batchingMaxPublishDelayMs?: number;
    compressionType?: CompressionType;
  }): Promise<Producer> {
    if (!this.connected || !this.client) {
      throw new ServiceUnavailableException('Pulsar is not configured');
    }
    let producer = this.producers.get(topic);

    if (!producer) {
      producer = await this.client.createProducer({
        topic,
        producerName: `indnetglobal-${topic}-${Date.now()}`,
        sendTimeoutMs: 30000,
        batchingEnabled: options?.batchingEnabled ?? true,
        batchingMaxMessages: options?.batchingMaxMessages ?? 1000,
        batchingMaxPublishDelayMs: options?.batchingMaxPublishDelayMs ?? 10,
        compressionType: options?.compressionType ?? 'LZ4',
        maxPendingMessages: 10000,
        maxPendingMessagesAcrossPartitions: 50000,
        blockIfQueueFull: true,
        cryptoKeyReader: undefined,
        schema: undefined,
      });

      this.producers.set(topic, producer);
      this.logger.log(`Created Pulsar producer for topic: ${topic}`);
    }

    return producer;
  }

  async send(params: PulsarSendParams): Promise<PulsarSendResult> {
    const producer = await this.getOrCreateProducer(params.topic, {
      batchingEnabled: params.batchingEnabled,
      batchingMaxMessages: params.batchingMaxMessages,
      batchingMaxPublishDelayMs: params.batchingMaxPublishDelayMs,
    });

    const message: ProducerMessage = {
      data: Buffer.from(params.messages[0].value),
      properties: params.messages[0].properties,
      partitionKey: params.messages[0].partitionKey ?? params.messages[0].key,
      eventTimestamp: params.messages[0].eventTime,
      replicationClusters: params.messages[0].replicationClusters,
    };

    const messageId = await producer.send(message);

    return {
      messageId: messageId.toString(),
      timestamp: Date.now(),
    };
  }

  async sendBatch(params: PulsarSendParams): Promise<PulsarSendResult[]> {
    const producer = await this.getOrCreateProducer(params.topic, {
      batchingEnabled: params.batchingEnabled,
      batchingMaxMessages: params.batchingMaxMessages,
      batchingMaxPublishDelayMs: params.batchingMaxPublishDelayMs,
    });

    const results: PulsarSendResult[] = [];

    for (const msg of params.messages) {
      const message: ProducerMessage = {
        data: Buffer.from(msg.value),
        properties: msg.properties,
        partitionKey: msg.partitionKey ?? msg.key,
        eventTimestamp: msg.eventTime,
        replicationClusters: msg.replicationClusters,
      };

      const messageId = await producer.send(message);
      results.push({
        messageId: messageId.toString(),
        timestamp: Date.now(),
      });
    }

    return results;
  }

  async closeProducer(topic: string): Promise<void> {
    const producer = this.producers.get(topic);
    if (producer) {
      await producer.close();
      this.producers.delete(topic);
      this.logger.log(`Closed Pulsar producer for ${topic}`);
    }
  }

  async flush(topic: string): Promise<void> {
    const producer = this.producers.get(topic);
    if (producer) {
      await producer.flush();
    }
  }

  getProducer(topic: string): any {
    return this.producers.get(topic);
  }

  isConnected(): boolean {
    return this.connected;
  }

  async healthCheck(): Promise<{ status: string; producers: number }> {
    return {
      status: this.connected ? 'healthy' : 'disconnected',
      producers: this.producers.size,
    };
  }
}
