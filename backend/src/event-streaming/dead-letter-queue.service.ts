import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DeadLetterEntry, DeadLetterStatus } from './entities/dead-letter-entry.entity';
import { EventMessage, MessageStatus } from './entities/event-message.entity';
import { EventStreamingService } from './event-streaming.service';

export interface DLQFilters {
  organizationId: string;
  topicId?: string;
  subscriptionId?: string;
  status?: DeadLetterStatus;
  errorType?: string;
  fromDate?: Date;
  toDate?: Date;
  limit?: number;
  offset?: number;
}

export interface DLQStats {
  total: number;
  pending: number;
  retrying: number;
  resolved: number;
  archived: number;
  byErrorType: Record<string, number>;
  byTopic: Record<string, number>;
  oldestEntry: Date | null;
  newestEntry: Date | null;
}

export interface RetryOptions {
  modifiedPayload?: any;
  redirectTopic?: string;
  skipValidation?: boolean;
}

@Injectable()
export class DeadLetterQueueService {
  private readonly logger = new Logger(DeadLetterQueueService.name);

  constructor(
    @InjectRepository(DeadLetterEntry)
    private readonly dlqRepository: Repository<DeadLetterEntry>,
    @InjectRepository(EventMessage)
    private readonly messageRepository: Repository<EventMessage>,
    @Inject(forwardRef(() => EventStreamingService))
    private readonly eventStreaming: EventStreamingService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getEntries(filters: DLQFilters): Promise<DeadLetterEntry[]> {
    const query = this.dlqRepository.createQueryBuilder('dlq')
      .where('dlq.organizationId = :organizationId', { organizationId: filters.organizationId });

    if (filters.topicId) query.andWhere('dlq.originalTopicId = :topicId', { topicId: filters.topicId });
    if (filters.subscriptionId) query.andWhere('dlq.subscriptionId = :subscriptionId', { subscriptionId: filters.subscriptionId });
    if (filters.status) query.andWhere('dlq.status = :status', { status: filters.status });
    if (filters.errorType) query.andWhere('dlq.error->>\'type\' = :errorType', { errorType: filters.errorType });
    if (filters.fromDate) query.andWhere('dlq.createdAt >= :fromDate', { fromDate: filters.fromDate });
    if (filters.toDate) query.andWhere('dlq.createdAt <= :toDate', { toDate: filters.toDate });

    query.orderBy('dlq.createdAt', 'DESC');
    if (filters.limit) query.limit(filters.limit);
    if (filters.offset) query.offset(filters.offset);

    return query.getMany();
  }

  async getEntry(id: string, organizationId: string): Promise<DeadLetterEntry | null> {
    return this.dlqRepository.findOne({ where: { id, organizationId } });
  }

  async getStats(filters: { organizationId: string; fromDate?: Date; toDate?: Date }): Promise<DLQStats> {
    const query = this.dlqRepository.createQueryBuilder('dlq')
      .where('dlq.organizationId = :organizationId', { organizationId: filters.organizationId });

    if (filters.fromDate) query.andWhere('dlq.createdAt >= :fromDate', { fromDate: filters.fromDate });
    if (filters.toDate) query.andWhere('dlq.createdAt <= :toDate', { toDate: filters.toDate });

    const entries = await query.getMany();

    const stats: DLQStats = {
      total: entries.length,
      pending: entries.filter(e => e.status === DeadLetterStatus.PENDING).length,
      retrying: entries.filter(e => e.status === DeadLetterStatus.RETRYING).length,
      resolved: entries.filter(e => e.status === DeadLetterStatus.RESOLVED).length,
      archived: entries.filter(e => e.status === DeadLetterStatus.ARCHIVED).length,
      byErrorType: {},
      byTopic: {},
      oldestEntry: null,
      newestEntry: null,
    };

    for (const entry of entries) {
      const errorType = entry.error?.type || 'Unknown';
      stats.byErrorType[errorType] = (stats.byErrorType[errorType] || 0) + 1;

      const topic = entry.originalTopic || 'Unknown';
      stats.byTopic[topic] = (stats.byTopic[topic] || 0) + 1;

      if (!stats.oldestEntry || entry.createdAt < stats.oldestEntry) {
        stats.oldestEntry = entry.createdAt;
      }
      if (!stats.newestEntry || entry.createdAt > stats.newestEntry) {
        stats.newestEntry = entry.createdAt;
      }
    }

    return stats;
  }

  async retryEntry(id: string, options: { modifiedPayload?: any; redirectTopic?: string } = {}, organizationId?: string): Promise<DeadLetterEntry> {
    const entry = await this.dlqRepository.findOne({ where: organizationId ? { id, organizationId } : { id } });
    if (!entry) throw new Error('Dead letter entry not found');

    if (entry.status === DeadLetterStatus.RESOLVED || entry.status === DeadLetterStatus.ARCHIVED) {
      throw new Error('Cannot retry resolved or archived entry');
    }

    entry.status = DeadLetterStatus.RETRYING;
    entry.retryCount++;
    entry.retryHistory.push({
      attempt: entry.retryCount,
      timestamp: new Date(),
      success: false,
    });

    await this.dlqRepository.save(entry);

    try {
      const payload = options.modifiedPayload || entry.originalPayload;
      const topic = options.redirectTopic || entry.originalTopic;

      await this.eventStreaming.publishEvent({
        organizationId: entry.organizationId,
        topic,
        key: entry.originalKey,
        payload,
        headers: {
          ...entry.originalHeaders,
          'x-dlq-retry': 'true',
          'x-dlq-entry-id': entry.id,
          'x-dlq-attempt': entry.retryCount.toString(),
        },
        correlationId: entry.originalHeaders?.['x-correlation-id'],
        causationId: entry.originalHeaders?.['x-causation-id'],
      });

      entry.status = DeadLetterStatus.RESOLVED;
      entry.resolvedAt = new Date();
      entry.resolution = {
        action: 'retry',
        notes: 'Retried successfully via DLQ',
      };
      entry.retryHistory[entry.retryHistory.length - 1].success = true;

    } catch (error) {
      entry.status = DeadLetterStatus.PENDING;
      entry.error = {
        ...entry.error,
        message: `${entry.error.message} | Retry failed: ${error.message}`,
      };
      entry.nextRetryAt = new Date(Date.now() + this.calculateBackoff(entry.retryCount));
      entry.retryHistory[entry.retryHistory.length - 1].error = {
        type: error.constructor.name,
        message: error.message,
      };
    }

    await this.dlqRepository.save(entry);
    return entry;
  }

  async retryBatch(ids: string[], options: { modifiedPayload?: any; redirectTopic?: string } = {}, organizationId?: string): Promise<{
    successful: number;
    failed: number;
    results: Array<{ id: string; success: boolean; error?: string }>;
  }> {
    const results = [];
    let successful = 0;
    let failed = 0;

    for (const id of ids) {
      try {
        await this.retryEntry(id, options, organizationId);
        results.push({ id, success: true });
        successful++;
      } catch (error) {
        results.push({ id, success: false, error: error.message });
        failed++;
      }
    }

    return { successful, failed, results };
  }

  async resolveEntry(id: string, resolution: {
    action: 'retry' | 'skip' | 'modify_payload' | 'redirect' | 'manual';
    modifiedPayload?: any;
    redirectTopic?: string;
    notes?: string;
    resolvedBy: string;
  }, organizationId?: string): Promise<DeadLetterEntry> {
    const entry = await this.dlqRepository.findOne({ where: organizationId ? { id, organizationId } : { id } });
    if (!entry) throw new Error('Dead letter entry not found');

    entry.status = DeadLetterStatus.RESOLVED;
    entry.resolvedAt = new Date();
    entry.resolvedBy = resolution.resolvedBy;
    entry.resolution = {
      action: resolution.action,
      modifiedPayload: resolution.modifiedPayload,
      redirectTopic: resolution.redirectTopic,
      notes: resolution.notes,
    };

    // If modified payload provided, could replay with new payload
    if (resolution.modifiedPayload) {
      await this.eventStreaming.publishEvent({
        organizationId: entry.organizationId,
        topic: resolution.redirectTopic || entry.originalTopic,
        key: entry.originalKey,
        payload: resolution.modifiedPayload,
        headers: {
          ...entry.originalHeaders,
          'x-dlq-resolved': 'true',
          'x-dlq-entry-id': entry.id,
        },
        correlationId: entry.originalHeaders?.['x-correlation-id'],
        causationId: entry.originalHeaders?.['x-causation-id'],
      });
    }

    await this.dlqRepository.save(entry);
    return entry;
  }

  async discardEntry(id: string, discardedBy: string, reason: string, organizationId?: string): Promise<DeadLetterEntry> {
    const entry = await this.dlqRepository.findOne({ where: organizationId ? { id, organizationId } : { id } });
    if (!entry) throw new Error('Dead letter entry not found');

    entry.status = DeadLetterStatus.DISCARDED;
    entry.resolution = {
      action: 'skip',
      notes: `Discarded by ${discardedBy}: ${reason}`,
    };
    entry.resolvedAt = new Date();
    entry.resolvedBy = discardedBy;

    return this.dlqRepository.save(entry);
  }

  async redirectEntry(id: string, targetTopic: string, modifiedPayload?: any, organizationId?: string): Promise<DeadLetterEntry> {
    const entry = await this.dlqRepository.findOne({ where: organizationId ? { id, organizationId } : { id } });
    if (!entry) throw new Error('Dead letter entry not found');

    await this.eventStreaming.publishEvent({
      organizationId: entry.organizationId,
      topic: targetTopic,
      key: entry.originalKey,
      payload: modifiedPayload || entry.originalPayload,
      headers: {
        ...entry.originalHeaders,
        'x-dlq-redirected': 'true',
        'x-dlq-entry-id': entry.id,
        'x-dlq-from-topic': entry.originalTopic,
      },
      correlationId: entry.originalHeaders?.['x-correlation-id'],
      causationId: entry.originalHeaders?.['x-causation-id'],
    });

    entry.status = DeadLetterStatus.RESOLVED;
    entry.resolution = {
      action: 'redirect',
      redirectTopic: targetTopic,
      notes: `Redirected to ${targetTopic}`,
    };
    entry.resolvedAt = new Date();

    return this.dlqRepository.save(entry);
  }

  async getErrorAnalysis(organizationId: string, days: number = 7): Promise<{
    topErrors: Array<{ error: string; count: number; percentage: number }>;
    errorTrends: Array<{ date: string; count: number }>;
    affectedTopics: Array<{ topic: string; count: number }>;
    affectedSubscriptions: Array<{ subscription: string; count: number }>;
  }> {
    const fromDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const entries = await this.dlqRepository
      .createQueryBuilder('dlq')
      .where('dlq.organizationId = :organizationId', { organizationId })
      .andWhere('dlq.createdAt >= :fromDate', { fromDate })
      .getMany();

    // Top errors
    const errorCounts: Record<string, number> = {};
    for (const entry of entries) {
      const errorKey = `${entry.error.type}: ${entry.error.message.substring(0, 100)}`;
      errorCounts[errorKey] = (errorCounts[errorKey] || 0) + 1;
    }

    const topErrors = Object.entries(errorCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([error, count]) => ({
        error,
        count,
        percentage: (count / entries.length) * 100,
      }));

    // Error trends by day
    const dailyCounts: Record<string, number> = {};
    for (const entry of entries) {
      const date = entry.createdAt.toISOString().split('T')[0];
      dailyCounts[date] = (dailyCounts[date] || 0) + 1;
    }

    const errorTrends = Object.entries(dailyCounts)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, count]) => ({ date, count }));

    // Affected topics
    const topicCounts: Record<string, number> = {};
    for (const entry of entries) {
      const topic = entry.originalTopic || 'Unknown';
      topicCounts[topic] = (topicCounts[topic] || 0) + 1;
    }

    const affectedTopics = Object.entries(topicCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([topic, count]) => ({ topic, count }));

    // Affected subscriptions (would need subscription lookup)
    const affectedSubscriptions: Array<{ subscription: string; count: number }> = [];

    return {
      topErrors,
      errorTrends,
      affectedTopics,
      affectedSubscriptions,
    };
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async processRetryQueue(): Promise<void> {
    const now = new Date();

    const entries = await this.dlqRepository.find({
      where: {
        status: DeadLetterStatus.PENDING,
        nextRetryAt: LessThan(now),
      },
      take: 100,
    });

    for (const entry of entries) {
      try {
        entry.status = DeadLetterStatus.RETRYING;
        await this.dlqRepository.save(entry);

        await this.retryEntry(entry.id, {}, entry.organizationId);
      } catch (error) {
        this.logger.error(`Failed to process retry for DLQ entry ${entry.id}: ${error.message}`);
        entry.status = DeadLetterStatus.PENDING;
        entry.nextRetryAt = new Date(Date.now() + this.calculateBackoff(entry.retryCount + 1));
        await this.dlqRepository.save(entry);
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupStaleEntries(): Promise<void> {
    const staleThreshold = new Date(Date.now() - 24 * 60 * 60 * 1000); // 24 hours

    // Mark entries that have been retrying for too long as pending
    await this.dlqRepository.update(
      {
        status: DeadLetterStatus.RETRYING,
        updatedAt: LessThan(staleThreshold),
      },
      {
        status: DeadLetterStatus.PENDING,
      }
    );
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async archiveOldEntries(): Promise<void> {
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

    const result = await this.dlqRepository.update(
      {
        status: DeadLetterStatus.RESOLVED,
        resolvedAt: LessThan(ninetyDaysAgo),
      },
      {
        status: DeadLetterStatus.ARCHIVED,
      }
    );

    this.logger.log(`Archived ${result.affected} old DLQ entries`);
  }

  private calculateBackoff(attempt: number): number {
    // Exponential backoff: 1min, 2min, 4min, 8min, 16min, 32min, max 60min
    const baseDelay = 60000; // 1 minute
    const maxDelay = 3600000; // 60 minutes
    const delay = Math.min(baseDelay * Math.pow(2, attempt - 1), maxDelay);

    // Add jitter (±10%)
    const jitter = delay * 0.1 * (Math.random() * 2 - 1);
    return Math.floor(delay + jitter);
  }

  async exportEntries(filters: DLQFilters, format: 'json' | 'csv' = 'json'): Promise<string> {
    const entries = await this.getEntries({ ...filters, limit: 10000 });

    if (format === 'json') {
      return JSON.stringify(entries, null, 2);
    }

    // CSV format
    const headers = ['ID', 'Topic', 'Subscription', 'Error Type', 'Error Message', 'Status', 'Retry Count', 'Created At', 'Resolved At'];
    const rows = entries.map(e => [
      e.id,
      e.originalTopic,
      e.subscriptionId || '',
      e.error.type,
      e.error.message.replace(/"/g, '""'),
      e.status,
      e.retryCount.toString(),
      e.createdAt.toISOString(),
      e.resolvedAt?.toISOString() || '',
    ]);

    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  }

  async purgeEntries(olderThanDays: number, statuses: DeadLetterStatus[] = [DeadLetterStatus.RESOLVED, DeadLetterStatus.DISCARDED]): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);

    const result = await this.dlqRepository.delete({
      status: In(statuses),
      createdAt: LessThan(cutoff),
    });

    this.logger.log(`Purged ${result.affected} DLQ entries older than ${olderThanDays} days`);
    return result.affected || 0;
  }
}
