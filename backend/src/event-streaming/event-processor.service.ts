import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DeepPartial, In, LessThan } from 'typeorm';
import { randomUUID } from 'crypto';
import { EventMessage, MessageStatus } from './entities/event-message.entity';
import { EventSubscription } from './entities/event-subscription.entity';
import { DeadLetterEntry, DeadLetterStatus } from './entities/dead-letter-entry.entity';
import { ProcessingMetrics, MetricGranularity } from './entities/processing-metrics.entity';
import { EventSchema } from './entities/event-schema.entity';
import { SchemaRegistryService } from './schema-registry.service';
import { DeadLetterQueueService } from './dead-letter-queue.service';
import * as crypto from 'crypto';

export interface ProcessingContext {
  message: EventMessage;
  subscription: EventSubscription;
  attempt: number;
  startTime: number;
}

export interface ProcessingResult {
  success: boolean;
  result?: any;
  error?: Error;
  latencyMs: number;
  shouldRetry: boolean;
  shouldDeadLetter: boolean;
}

@Injectable()
export class EventProcessorService {
  private readonly logger = new Logger(EventProcessorService.name);
  private processors: Map<string, EventProcessor> = new Map();
  private running = false;

  constructor(
    @InjectRepository(EventMessage)
    private readonly messageRepository: Repository<EventMessage>,
    @InjectRepository(EventSubscription)
    private readonly subscriptionRepository: Repository<EventSubscription>,
    @InjectRepository(DeadLetterEntry)
    private readonly dlqRepository: Repository<DeadLetterEntry>,
    @InjectRepository(ProcessingMetrics)
    private readonly metricsRepository: Repository<ProcessingMetrics>,
    @InjectRepository(EventSchema)
    private readonly schemaRepository: Repository<EventSchema>,
    private readonly schemaRegistry: SchemaRegistryService,
    @Inject(forwardRef(() => DeadLetterQueueService))
    private readonly dlqService: DeadLetterQueueService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  registerProcessor(topic: string, processor: EventProcessor): void {
    this.processors.set(topic, processor);
    this.logger.log(`Registered processor for topic: ${topic}`);
  }

  async processMessage(context: ProcessingContext): Promise<ProcessingResult> {
    const startTime = Date.now();
    const { message, subscription, attempt } = context;

    try {
      // Validate schema if available
      if (message.headers['x-schema-id']) {
        const validation = await this.schemaRegistry.validateEvent(
          message.headers['x-schema-id'],
          message.payload
        );
        if (!validation.valid) {
          throw new Error(`Schema validation failed: ${validation.errors.map(e => e.message).join(', ')}`);
        }
      }

      // Find processor
      const processor = this.processors.get(subscription.topicId);
      if (!processor) {
        throw new Error(`No processor registered for topic ${subscription.topicId}`);
      }

      // Execute processor
      const result = await processor.process(message.payload, {
        message,
        subscription,
        attempt,
      });

      const latencyMs = Date.now() - startTime;

      // Update message status
      await this.messageRepository.update(message.id, {
        status: MessageStatus.CONSUMED,
        consumedAt: new Date(),
        latencyMs: latencyMs.toString(),
      });

      // Record metrics
      await this.recordMetrics(subscription, latencyMs, true, attempt);

      this.eventEmitter.emit('event.processed', {
        messageId: message.id,
        subscriptionId: subscription.id,
        latencyMs,
        attempt,
      });

      return {
        success: true,
        result,
        latencyMs,
        shouldRetry: false,
        shouldDeadLetter: false,
      };
    } catch (error) {
      const latencyMs = Date.now() - startTime;

      // Check if should retry
      const shouldRetry = attempt < (message.maxRetries || 3);
      const shouldDeadLetter = !shouldRetry;

      if (shouldRetry) {
        // Update message for retry
        await this.messageRepository.update(message.id, {
          retryCount: attempt,
          status: MessageStatus.PENDING,
          error: error.message,
        });

        // Schedule retry with exponential backoff
        const delay = Math.min(1000 * Math.pow(2, attempt), 300000); // Max 5 minutes
        setTimeout(() => {
          this.eventEmitter.emit('event.retry', {
            messageId: message.id,
            attempt: attempt + 1,
          });
        }, delay);

        this.eventEmitter.emit('event.retry_scheduled', {
          messageId: message.id,
          attempt: attempt + 1,
          delay,
        });
      } else {
        // Move to dead letter queue
        await this.moveToDeadLetter(message, subscription, error, attempt);
      }

      await this.recordMetrics(subscription, latencyMs, false, attempt);

      return {
        success: false,
        error,
        latencyMs,
        shouldRetry,
        shouldDeadLetter,
      };
    }
  }

  private async moveToDeadLetter(
    message: EventMessage,
    subscription: EventSubscription,
    error: Error,
    attempt: number
  ): Promise<void> {
    const dlqEntry = this.dlqRepository.create({
      id: `dlq-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      organizationId: message.organizationId,
      originalTopicId: message.topicId,
      originalTopic: subscription.topicId,
      subscriptionId: subscription.id,
      originalMessageId: message.id,
      originalPartition: message.partition,
      originalOffset: message.offset,
      originalKey: message.key,
      originalHeaders: message.headers,
      originalPayload: message.payload,
      error: {
        type: error.constructor.name,
        message: error.message,
        code: (error as any).code,
        stack: error.stack,
        context: {
          attempt,
          subscriptionId: subscription.id,
        },
      },
      retryHistory: [{
        attempt,
        timestamp: new Date(),
        error: {
          type: error.constructor.name,
          message: error.message,
        },
        success: false,
      }],
      status: DeadLetterStatus.PENDING,
      maxRetries: message.maxRetries || 3,
      retryCount: attempt,
    });

    await this.dlqRepository.save(dlqEntry);

    // Update message status
    await this.messageRepository.update(message.id, {
      status: MessageStatus.DEAD_LETTER,
      error: error.message,
    });

    this.eventEmitter.emit('event.dead_lettered', {
      messageId: message.id,
      dlqEntryId: dlqEntry.id,
      error: error.message,
    });

    this.logger.warn(`Message ${message.id} moved to DLQ after ${attempt} attempts`);
  }

  private async recordMetrics(
    subscription: EventSubscription,
    latencyMs: number,
    success: boolean,
    attempt: number
  ): Promise<void> {
    const metrics = this.metricsRepository.create({
      id: randomUUID(),
      organizationId: subscription.organizationId,
      topicId: subscription.topicId,
      subscriptionId: subscription.id,
      granularity: MetricGranularity.MINUTE,
      timestamp: new Date(),
      messagesConsumed: String(success ? 1 : 0),
      messagesFailed: String(success ? 0 : 1),
      messagesRetried: String(attempt > 1 ? 1 : 0),
      consumeLatencyAvg: latencyMs.toString(),
      consumeLatencyP50: latencyMs.toString(),
      consumeLatencyP95: latencyMs.toString(),
      consumeLatencyP99: latencyMs.toString(),
      endToEndLatencyAvg: latencyMs.toString(),
      errorRate: success ? '0' : '100',
    } as DeepPartial<ProcessingMetrics>);

    await this.metricsRepository.save(metrics);
  }

  async processBatch(messages: EventMessage[], subscription: EventSubscription): Promise<ProcessingResult[]> {
    const results: ProcessingResult[] = [];

    for (let i = 0; i < messages.length; i++) {
      const context: ProcessingContext = {
        message: messages[i],
        subscription,
        attempt: messages[i].retryCount + 1,
        startTime: Date.now(),
      };

      const result = await this.processMessage(context);
      results.push(result);
    }

    return results;
  }

  async getProcessingStats(subscriptionId: string): Promise<{
    totalProcessed: number;
    totalFailed: number;
    averageLatency: number;
    successRate: number;
  }> {
    const messages = await this.messageRepository
      .createQueryBuilder('m')
      .where('m.subscriptionId = :subscriptionId', { subscriptionId })
      .andWhere('m.status IN (:...statuses)', {
        statuses: [MessageStatus.CONSUMED, MessageStatus.FAILED, MessageStatus.DEAD_LETTER]
      })
      .getMany();

    const total = messages.length;
    const failed = messages.filter(m => m.status === MessageStatus.FAILED || m.status === MessageStatus.DEAD_LETTER).length;
    const success = total - failed;
    const avgLatency = messages.reduce((sum, m) => sum + (Number(m.latencyMs) || 0), 0) / total;

    return {
      totalProcessed: total,
      totalFailed: failed,
      averageLatency: avgLatency || 0,
      successRate: total > 0 ? (success / total) * 100 : 100,
    };
  }

  async replayFailedMessages(subscriptionId: string, fromDate?: Date): Promise<number> {
    const query = this.messageRepository.createQueryBuilder('m')
      .where('m.subscriptionId = :subscriptionId', { subscriptionId })
      .andWhere('m.status IN (:...statuses)', {
        statuses: [MessageStatus.FAILED, MessageStatus.DEAD_LETTER]
      });

    if (fromDate) {
      query.andWhere('m.createdAt >= :fromDate', { fromDate });
    }

    const messages = await query.getMany();

    for (const message of messages) {
      message.status = MessageStatus.PENDING;
      message.retryCount = 0;
      message.error = null;
      await this.messageRepository.save(message);

      this.eventEmitter.emit('event.replay', {
        messageId: message.id,
        subscriptionId,
      });
    }

    this.logger.log(`Replaying ${messages.length} failed messages for subscription ${subscriptionId}`);
    return messages.length;
  }

  async getProcessingLatency(subscriptionId: string, percentiles: number[] = [50, 95, 99]): Promise<Record<number, number>> {
    const messages = await this.messageRepository.find({
      where: {
        subscriptionId,
        status: MessageStatus.CONSUMED,
      },
      select: ['latencyMs'],
    });

    const latencies = messages
      .map(m => Number(m.latencyMs))
      .filter(l => l > 0)
      .sort((a, b) => a - b);

    if (latencies.length === 0) {
      return Object.fromEntries(percentiles.map(p => [p, 0]));
    }

    const result: Record<number, number> = {};
    for (const p of percentiles) {
      const index = Math.ceil(latencies.length * (p / 100)) - 1;
      result[p] = latencies[Math.max(0, index)];
    }

    return result;
  }
}

export interface EventProcessor {
  process(payload: any, context: {
    message: EventMessage;
    subscription: EventSubscription;
    attempt: number;
  }): Promise<any>;
}
