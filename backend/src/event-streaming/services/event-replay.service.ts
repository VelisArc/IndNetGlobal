import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EventStream } from '../entities/event-stream.entity';
import { EventSubscription } from '../entities/event-subscription.entity';
import { EventProcessingLog } from '../entities/event-processing-log.entity';
import { EventStreamType } from '../entities/event-stream.entity';
import { EventProcessingStatus, EventProcessingStage } from '../entities/event-processing-log.entity';

export interface ReplayJob {
  id: string;
  organizationId: string;
  eventStreamId: string;
  subscriptionId?: string;
  status: ReplayJobStatus;
  progress: ReplayProgress;
  config: ReplayConfig;
  startedAt: Date;
  completedAt?: Date;
  error?: string;
  result?: ReplayResult;
}

export enum ReplayJobStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export interface ReplayConfig {
  timeRange: {
    start: Date;
    end: Date;
  };
  filters?: {
    topics?: string[];
    eventIds?: string[];
    correlationIds?: string[];
    statuses?: EventProcessingStatus[];
    stages?: EventProcessingStage[];
  };
  targetSubscriptionId?: string;
  targetStreamId?: string;
  transformation?: {
    enabled: boolean;
    transformationId?: string;
    customTransform?: string;
  };
  options: {
    batchSize: number;
    concurrency: number;
    rateLimitEps?: number; // events per second
    skipSuccessful: boolean;
    skipFiltered: boolean;
    preserveTimestamps: boolean;
    preserveOrdering: boolean;
    resetOffsets: boolean;
  };
}

export interface ReplayProgress {
  totalEvents: number;
  processedEvents: number;
  successfulEvents: number;
  failedEvents: number;
  filteredEvents: number;
  currentBatch: number;
  totalBatches: number;
  throughputEps: number;
  estimatedTimeRemainingMs: number;
  lastProcessedEvent?: {
    id: string;
    timestamp: Date;
  };
}

export interface ReplayResult {
  totalEvents: number;
  successfulEvents: number;
  failedEvents: number;
  filteredEvents: number;
  durationMs: number;
  avgThroughputEps: number;
  errors: Array<{
    eventId: string;
    error: string;
    timestamp: Date;
  }>;
}

export interface ReplayFilters {
  eventStreamId?: string;
  subscriptionId?: string;
  status?: ReplayJobStatus[];
  page?: number;
  limit?: number;
}

@Injectable()
export class EventReplayService {
  private readonly logger = new Logger(EventReplayService.name);
  private replayJobs = new Map<string, ReplayJob>();
  private activeReplays = new Set<string>();

  constructor(
    @InjectRepository(EventStream)
    private readonly eventStreamRepo: Repository<EventStream>,
    @InjectRepository(EventSubscription)
    private readonly eventSubscriptionRepo: Repository<EventSubscription>,
    @InjectRepository(EventProcessingLog)
    private readonly eventProcessingLogRepo: Repository<EventProcessingLog>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createReplayJob(organizationId: string, config: ReplayConfig): Promise<ReplayJob> {
    if (!Number.isInteger(config.options.batchSize) || config.options.batchSize < 1) {
      throw new Error('Replay batch size must be a positive integer');
    }
    if (!Number.isInteger(config.options.concurrency) || config.options.concurrency < 1) {
      throw new Error('Replay concurrency must be a positive integer');
    }
    const start = new Date(config.timeRange.start);
    const end = new Date(config.timeRange.end);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end) {
      throw new Error('Replay time range is invalid');
    }

    let targetStream: EventStream | null = null;
    let targetSubscription: EventSubscription | null = null;
    if (config.targetSubscriptionId) {
      targetSubscription = await this.eventSubscriptionRepo.findOne({
        where: { id: config.targetSubscriptionId, organizationId },
        relations: ['event_stream'],
      });
      if (!targetSubscription) {
        throw new Error('Target subscription not found');
      }
      targetStream = targetSubscription.event_stream ?? null;
      if (!targetStream) throw new Error('Target subscription is not linked to an event stream');
    }

    if (config.targetStreamId) {
      const requestedStream = await this.eventStreamRepo.findOne({
        where: { id: config.targetStreamId, organization_id: organizationId },
      });
      if (!requestedStream) {
        throw new Error('Target stream not found');
      }
      if (targetStream && targetStream.id !== requestedStream.id) {
        throw new Error('Target stream does not match the target subscription');
      }
      targetStream = requestedStream;
    }
    if (!targetStream) throw new Error('A target stream or subscription is required');

    const jobId = `replay-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    const job: ReplayJob = {
      id: jobId,
      organizationId,
      eventStreamId: targetStream.id,
      subscriptionId: config.targetSubscriptionId,
      status: ReplayJobStatus.PENDING,
      progress: {
        totalEvents: 0,
        processedEvents: 0,
        successfulEvents: 0,
        failedEvents: 0,
        filteredEvents: 0,
        currentBatch: 0,
        totalBatches: 0,
        throughputEps: 0,
        estimatedTimeRemainingMs: 0,
      },
      config,
      startedAt: new Date(),
    };

    this.replayJobs.set(jobId, job);
    this.logger.log(`Created replay job ${jobId}`);

    // Start replay asynchronously
    this.executeReplayJob(jobId).catch(error => {
      this.logger.error(`Replay job ${jobId} failed`, error);
      job.status = ReplayJobStatus.FAILED;
      job.error = error.message;
      job.completedAt = new Date();
      this.eventEmitter.emit('replay.job.failed', { jobId, error: error.message });
    });

    return job;
  }

  private async executeReplayJob(jobId: string): Promise<void> {
    const job = this.replayJobs.get(jobId);
    if (!job) return;

    job.status = ReplayJobStatus.RUNNING;
    this.activeReplays.add(jobId);
    this.eventEmitter.emit('replay.job.started', { jobId });

    const startTime = Date.now();
    const { config } = job;

    try {
      // Query events to replay
      const events = await this.queryEventsForReplay(job.organizationId, config);
      job.progress.totalEvents = events.length;
      job.progress.totalBatches = Math.ceil(events.length / config.options.batchSize);

      this.logger.log(`Replay job ${jobId}: Found ${events.length} events to replay`);

      if (events.length === 0) {
        job.status = ReplayJobStatus.COMPLETED;
        job.completedAt = new Date();
        job.result = this.createResult(job, startTime, []);
        this.eventEmitter.emit('replay.job.completed', { jobId, result: job.result });
        return;
      }

      // Process in batches
      const errors: ReplayResult['errors'] = [];
      let successful = 0;
      let failed = 0;
      let filtered = 0;

      for (let i = 0; i < events.length; i += config.options.batchSize) {
        if (!this.activeReplays.has(jobId)) {
          job.status = ReplayJobStatus.CANCELLED;
          break;
        }

        while (this.isPaused(job)) {
          await new Promise(r => setTimeout(r, 1000));
          if (!this.activeReplays.has(jobId)) {
            job.status = ReplayJobStatus.CANCELLED;
            break;
          }
        }

        if (job.status === ReplayJobStatus.CANCELLED) break;

        const batch = events.slice(i, i + config.options.batchSize);
        job.progress.currentBatch = Math.floor(i / config.options.batchSize) + 1;

        // Process batch with concurrency control
        const results = await this.processBatch(jobId, batch, config);
        for (const result of results) {
          if (result.success) {
            successful++;
          } else if (result.filtered) {
            filtered++;
          } else {
            failed++;
            errors.push({
              eventId: result.eventId,
              error: result.error || 'Unknown error',
              timestamp: new Date(),
            });
          }
        }

        job.progress.processedEvents = i + batch.length;
        job.progress.successfulEvents = successful;
        job.progress.failedEvents = failed;
        job.progress.filteredEvents = filtered;

        // Update throughput
        const elapsed = Date.now() - startTime;
        job.progress.throughputEps = job.progress.processedEvents / (elapsed / 1000);
        job.progress.estimatedTimeRemainingMs = (job.progress.totalEvents - job.progress.processedEvents) / (job.progress.throughputEps || 1) * 1000;
        job.progress.lastProcessedEvent = {
          id: batch[batch.length - 1].event_id,
          timestamp: batch[batch.length - 1].timestamp,
        };

        // Emit progress
        this.eventEmitter.emit('replay.job.progress', { jobId, progress: job.progress });

        // Rate limiting
        if (config.options.rateLimitEps && config.options.rateLimitEps > 0) {
          const batchDuration = 1000 * batch.length / config.options.rateLimitEps;
          const actualDuration = Date.now() - startTime - elapsed;
          if (actualDuration < batchDuration) {
            await new Promise(r => setTimeout(r, batchDuration - actualDuration));
          }
        }
      }

      job.status = job.status === ReplayJobStatus.CANCELLED ? ReplayJobStatus.CANCELLED : ReplayJobStatus.COMPLETED;
      job.completedAt = new Date();
      job.result = this.createResult(job, startTime, errors);
      this.eventEmitter.emit('replay.job.completed', { jobId, result: job.result });

    } catch (error) {
      job.status = ReplayJobStatus.FAILED;
      job.error = error instanceof Error ? error.message : String(error);
      job.completedAt = new Date();
      this.eventEmitter.emit('replay.job.failed', { jobId, error: job.error });
    } finally {
      this.activeReplays.delete(jobId);
    }
  }

  private isPaused(job: ReplayJob): boolean {
    return job.status === ReplayJobStatus.PAUSED;
  }

  private async queryEventsForReplay(organizationId: string, config: ReplayConfig): Promise<EventProcessingLog[]> {
    const qb = this.eventProcessingLogRepo.createQueryBuilder('log')
      .where('log.organization_id = :organizationId', { organizationId })
      .andWhere('log.timestamp BETWEEN :start AND :end', {
        start: config.timeRange.start,
        end: config.timeRange.end,
      });

    if (config.filters?.topics?.length) {
      qb.andWhere('log.topic IN (:...topics)', { topics: config.filters.topics });
    }
    if (config.filters?.eventIds?.length) {
      qb.andWhere('log.event_id IN (:...eventIds)', { eventIds: config.filters.eventIds });
    }
    if (config.filters?.correlationIds?.length) {
      qb.andWhere('log.correlation_id IN (:...correlationIds)', { correlationIds: config.filters.correlationIds });
    }
    if (config.filters?.statuses?.length) {
      qb.andWhere('log.status IN (:...statuses)', { statuses: config.filters.statuses });
    } else if (config.options.skipSuccessful) {
      qb.andWhere('log.status != :success', { success: EventProcessingStatus.SUCCESS });
    }
    if (config.options.skipFiltered) {
      qb.andWhere('log.status != :filtered', { filtered: EventProcessingStatus.FILTERED });
    }
    if (config.filters?.stages?.length) {
      qb.andWhere('log.stage IN (:...stages)', { stages: config.filters.stages });
    }

    if (config.options.preserveOrdering) {
      qb.orderBy('log.timestamp', 'ASC').addOrderBy('log.id', 'ASC');
    } else {
      qb.orderBy('log.timestamp', 'ASC');
    }

    return qb.getMany();
  }

  private async processBatch(
    jobId: string,
    events: EventProcessingLog[],
    config: ReplayConfig,
  ): Promise<Array<{ eventId: string; success: boolean; filtered: boolean; error?: string }>> {
    const results = await Promise.all(
      events.map(event => this.processEvent(jobId, event, config))
    );
    return results;
  }

  private async processEvent(
    jobId: string,
    log: EventProcessingLog,
    config: ReplayConfig,
  ): Promise<{ eventId: string; success: boolean; filtered: boolean; error?: string }> {
    try {
      // Apply transformation if configured
      let payload = log.parsed_payload || (log.event_payload ? JSON.parse(log.event_payload) : null);
      if (config.transformation?.enabled) {
        payload = await this.applyTransformation(payload, config.transformation);
      }

      // Determine target
      let targetStreamId = config.targetStreamId;
      let targetSubscriptionId = config.targetSubscriptionId;

      // If no explicit target, replay to same stream/subscription
      if (!targetStreamId && !targetSubscriptionId) {
        targetSubscriptionId = log.subscription_id;
      }

      // Replay event
      if (targetSubscriptionId) {
        await this.replayToSubscription(targetSubscriptionId, log, payload, config.options.preserveTimestamps);
      } else if (targetStreamId) {
        await this.replayToStream(targetStreamId, log, payload, config.options.preserveTimestamps);
      }

      return { eventId: log.event_id, success: true, filtered: false };
    } catch (error) {
      return {
        eventId: log.event_id,
        success: false,
        filtered: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  private async applyTransformation(payload: any, transformation: ReplayConfig['transformation']): Promise<any> {
    if (!transformation || !transformation.enabled) return payload;

    if (transformation.customTransform) {
      try {
        // In production, use a safe sandboxed evaluation
        // const transformFn = new Function('event', transformation.customTransform);
        // return transformFn(payload);
        this.logger.warn('Custom transformation not executed in sandbox');
      } catch (e) {
        this.logger.error('Custom transformation failed', e);
      }
    }
    return payload;
  }

  private async replayToSubscription(
    subscriptionId: string,
    log: EventProcessingLog,
    payload: any,
    preserveTimestamps: boolean,
  ): Promise<void> {
    // This would integrate with EventProducerService to send the event
    // For now, log the replay action
    this.logger.debug(`Replaying event ${log.event_id} to subscription ${subscriptionId}`);
  }

  private async replayToStream(
    streamId: string,
    log: EventProcessingLog,
    payload: any,
    preserveTimestamps: boolean,
  ): Promise<void> {
    // This would integrate with EventProducerService to send the event
    this.logger.debug(`Replaying event ${log.event_id} to stream ${streamId}`);
  }

  private createResult(job: ReplayJob, startTime: number, errors: ReplayResult['errors']): ReplayResult {
    const duration = Date.now() - startTime;
    return {
      totalEvents: job.progress.totalEvents,
      successfulEvents: job.progress.successfulEvents,
      failedEvents: job.progress.failedEvents,
      filteredEvents: job.progress.filteredEvents,
      durationMs: duration,
      avgThroughputEps: duration > 0 ? job.progress.totalEvents / (duration / 1000) : 0,
      errors,
    };
  }

  async getReplayJob(jobId: string): Promise<ReplayJob | null> {
    return this.replayJobs.get(jobId) || null;
  }

  async listReplayJobs(organizationId: string, filters: ReplayFilters = {}): Promise<{ items: ReplayJob[]; total: number }> {
    let jobs = Array.from(this.replayJobs.values())
      .filter(j => j.organizationId === organizationId);

    if (filters.eventStreamId) {
      jobs = jobs.filter(j => j.eventStreamId === filters.eventStreamId);
    }
    if (filters.subscriptionId) {
      jobs = jobs.filter(j => j.subscriptionId === filters.subscriptionId);
    }
    if (filters.status?.length) {
      jobs = jobs.filter(j => filters.status!.includes(j.status));
    }

    jobs.sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    const start = (page - 1) * limit;

    return {
      items: jobs.slice(start, start + limit),
      total: jobs.length,
    };
  }

  async pauseReplayJob(jobId: string): Promise<void> {
    const job = this.replayJobs.get(jobId);
    if (!job || job.status !== ReplayJobStatus.RUNNING) {
      throw new Error('Job not running');
    }
    job.status = ReplayJobStatus.PAUSED;
    this.eventEmitter.emit('replay.job.paused', { jobId });
  }

  async resumeReplayJob(jobId: string): Promise<void> {
    const job = this.replayJobs.get(jobId);
    if (!job || job.status !== ReplayJobStatus.PAUSED) {
      throw new Error('Job not paused');
    }
    job.status = ReplayJobStatus.RUNNING;
    this.eventEmitter.emit('replay.job.resumed', { jobId });
  }

  async cancelReplayJob(jobId: string): Promise<void> {
    const job = this.replayJobs.get(jobId);
    if (!job || ![ReplayJobStatus.PENDING, ReplayJobStatus.RUNNING, ReplayJobStatus.PAUSED].includes(job.status)) {
      throw new Error('Job not cancellable');
    }
    this.activeReplays.delete(jobId);
    job.status = ReplayJobStatus.CANCELLED;
    job.completedAt = new Date();
    this.eventEmitter.emit('replay.job.cancelled', { jobId });
  }

  async getReplayStats(organizationId: string): Promise<{
    totalJobs: number;
    runningJobs: number;
    completedJobs: number;
    failedJobs: number;
    totalEventsReplayed: number;
    avgSuccessRate: number;
  }> {
    const jobs = Array.from(this.replayJobs.values())
      .filter(j => j.organizationId === organizationId);

    const total = jobs.length;
    const running = jobs.filter(j => j.status === ReplayJobStatus.RUNNING).length;
    const completed = jobs.filter(j => j.status === ReplayJobStatus.COMPLETED).length;
    const failed = jobs.filter(j => j.status === ReplayJobStatus.FAILED).length;

    const completedJobs = jobs.filter(j => j.status === ReplayJobStatus.COMPLETED);
    const totalReplayed = completedJobs.reduce((sum, j) => sum + (j.result?.totalEvents || 0), 0);
    const totalSuccessful = completedJobs.reduce((sum, j) => sum + (j.result?.successfulEvents || 0), 0);
    const avgSuccess = totalReplayed > 0 ? totalSuccessful / totalReplayed : 1;

    return {
      totalJobs: total,
      runningJobs: running,
      completedJobs: completed,
      failedJobs: failed,
      totalEventsReplayed: totalReplayed,
      avgSuccessRate: avgSuccess,
    };
  }

  async cleanupOldJobs(organizationId: string, olderThanDays: number = 30): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);
    let cleaned = 0;

    for (const [jobId, job] of this.replayJobs) {
      if (job.organizationId === organizationId && job.startedAt < cutoff) {
        this.replayJobs.delete(jobId);
        cleaned++;
      }
    }

    return cleaned;
  }
}
