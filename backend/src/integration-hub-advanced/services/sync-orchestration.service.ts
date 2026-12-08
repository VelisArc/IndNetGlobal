import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue, Job } from 'bullmq';
import { Cron, CronExpression } from '@nestjs/schedule';

import { SyncJob } from '../entities/sync-job.entity';
import { SyncLog } from '../entities/sync-log.entity';
import { Integration } from '../entities/integration.entity';
import { Connection } from '../entities/connection.entity';
import { Connector } from '../entities/connector.entity';
import { DataTransformationService } from './data-transformation.service';
import { ConnectionManagerService } from './connection-manager.service';

interface SyncConfig {
  integrationId: string;
  type: 'full' | 'incremental' | 'realtime' | 'manual';
  filters?: Record<string, any>;
  parameters?: Record<string, any>;
  priority?: number;
}

export interface SyncResult {
  jobId: string;
  status: 'completed' | 'failed' | 'partial' | 'cancelled';
  recordsProcessed: number;
  recordsSucceeded: number;
  recordsFailed: number;
  durationMs: number;
  errors: any[];
}

@Injectable()
export class SyncOrchestrationService {
  private readonly logger = new Logger(SyncOrchestrationService.name);
  private readonly activeSyncs: Map<string, AbortController> = new Map();
  private readonly syncStrategies: Map<string, SyncStrategy> = new Map();

  constructor(
    @InjectRepository(SyncJob)
    private readonly jobRepo: Repository<SyncJob>,
    @InjectRepository(SyncLog)
    private readonly logRepo: Repository<SyncLog>,
    @InjectRepository(Integration)
    private readonly integrationRepo: Repository<Integration>,
    @InjectRepository(Connection)
    private readonly connectionRepo: Repository<Connection>,
    @InjectRepository(Connector)
    private readonly connectorRepo: Repository<Connector>,
    private readonly transformationService: DataTransformationService,
    readonly connectionManager: ConnectionManagerService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('sync-jobs')
    private readonly syncQueue: Queue,
  ) {
    this.registerBuiltInStrategies();
  }

  private registerBuiltInStrategies(): void {
    this.syncStrategies.set('rest', new RestSyncStrategy(this));
    this.syncStrategies.set('graphql', new GraphQLSyncStrategy(this));
    this.syncStrategies.set('database', new DatabaseSyncStrategy(this));
    this.syncStrategies.set('file', new FileSyncStrategy(this));
    this.syncStrategies.set('webhook', new WebhookSyncStrategy(this));
    this.syncStrategies.set('sftp', new SFTPSyncStrategy(this));
  }

  async scheduleSync(config: SyncConfig): Promise<SyncJob> {
    const integration = await this.integrationRepo.findOne({ where: { integrationId: config.integrationId } });
    if (!integration) throw new Error(`Integration ${config.integrationId} not found`);

    const job = this.jobRepo.create({
      jobId: crypto.randomUUID(),
      tenantId: integration.tenantId,
      integrationId: config.integrationId,
      type: config.type,
      parameters: config.parameters,
      filters: config.filters,
      scheduledAt: new Date(),
      status: 'pending',
      maxRetries: 3,
    });

    const saved = await this.jobRepo.save(job);

    if (config.type === 'manual' || config.type === 'realtime') {
      await this.syncQueue.add('execute-sync', { jobId: saved.jobId }, { priority: config.priority || 0 });
    } else {
      await this.syncQueue.add('execute-sync', { jobId: saved.jobId }, { delay: 0 });
    }

    return saved;
  }

  async executeSync(jobId: string): Promise<SyncResult> {
    const job = await this.jobRepo.findOne({ where: { jobId } });
    if (!job) throw new Error(`Job ${jobId} not found`);

    const integration = await this.integrationRepo.findOne({ where: { integrationId: job.integrationId } });
    if (!integration) throw new Error(`Integration ${job.integrationId} not found`);

    const connection = await this.connectionRepo.findOne({ where: { connectionId: integration.configuration?.connectionId } });
    if (!connection) throw new Error(`Connection not found for integration`);

    const connector = await this.connectorRepo.findOne({ where: { connectorId: integration.connectorId } });
    if (!connector) throw new Error(`Connector ${integration.connectorId} not found`);

    job.status = 'running';
    job.startedAt = new Date();
    await this.jobRepo.save(job);

    await this.logSync(job.jobId, job.integrationId, job.tenantId, 'info', `Starting ${job.type} sync`, { type: job.type });

    const controller = new AbortController();
    this.activeSyncs.set(jobId, controller);

    const startTime = Date.now();
    let recordsProcessed = 0;
    let recordsSucceeded = 0;
    let recordsFailed = 0;
    const errors: any[] = [];

    try {
      const strategy = this.syncStrategies.get(connector.capabilities?.syncType || 'rest');
      if (!strategy) throw new Error(`No sync strategy for connector`);

      const result = await strategy.sync({
        job,
        integration,
        connection,
        connector,
        abortSignal: controller.signal,
        onProgress: async (processed: number, succeeded: number, failed: number, batchErrors: any[]) => {
          recordsProcessed = processed;
          recordsSucceeded = succeeded;
          recordsFailed = failed;
          errors.push(...batchErrors);
          
          job.recordsProcessed = processed;
          job.recordsSucceeded = succeeded;
          job.recordsFailed = failed;
          await this.jobRepo.save(job);
        },
      });

      recordsProcessed = result.recordsProcessed;
      recordsSucceeded = result.recordsSucceeded;
      recordsFailed = result.recordsFailed;
      errors.push(...result.errors);

      job.status = recordsFailed > 0 && recordsSucceeded === 0 ? 'failed' : recordsFailed > 0 ? 'partial' : 'completed';
      job.completedAt = new Date();
      job.recordsProcessed = recordsProcessed;
      job.recordsSucceeded = recordsSucceeded;
      job.recordsFailed = recordsFailed;
      job.errorMessage = errors.length > 0 ? errors.map(e => e.message).join('; ') : null;
      await this.jobRepo.save(job);

      integration.lastSyncAt = new Date();
      integration.syncCount++;
      integration.errorCount += recordsFailed;
      integration.lastError = job.errorMessage;
      integration.lastErrorAt = recordsFailed > 0 ? new Date() : integration.lastErrorAt;
      await this.integrationRepo.save(integration);

      await this.logSync(jobId, job.integrationId, job.tenantId, 'info', `Sync ${job.status}`, {
        processed: recordsProcessed,
        succeeded: recordsSucceeded,
        failed: recordsFailed,
        duration: Date.now() - startTime,
      });

      await this.eventEmitter.emitAsync('sync.completed', {
        jobId,
        integrationId: job.integrationId,
        tenantId: job.tenantId,
        status: job.status,
        recordsProcessed,
        recordsSucceeded,
        recordsFailed,
        durationMs: Date.now() - startTime,
        timestamp: new Date(),
      });

      return {
        jobId,
        status: this.toSyncResultStatus(job.status),
        recordsProcessed,
        recordsSucceeded,
        recordsFailed,
        durationMs: Date.now() - startTime,
        errors,
      };
    } catch (error) {
      job.status = 'failed';
      job.completedAt = new Date();
      job.errorMessage = error.message;
      await this.jobRepo.save(job);

      integration.errorCount++;
      integration.lastError = error.message;
      integration.lastErrorAt = new Date();
      await this.integrationRepo.save(integration);

      await this.logSync(jobId, job.integrationId, job.tenantId, 'error', `Sync failed: ${error.message}`, { error: error.stack });

      await this.eventEmitter.emitAsync('sync.failed', {
        jobId,
        integrationId: job.integrationId,
        tenantId: job.tenantId,
        error: error.message,
        timestamp: new Date(),
      });

      return {
        jobId,
        status: 'failed',
        recordsProcessed,
        recordsSucceeded,
        recordsFailed,
        durationMs: Date.now() - startTime,
        errors: [{ message: error.message }],
      };
    } finally {
      this.activeSyncs.delete(jobId);
    }
  }

  async cancelSync(jobId: string): Promise<void> {
    const controller = this.activeSyncs.get(jobId);
    if (controller) {
      controller.abort();
      this.activeSyncs.delete(jobId);
    }

    const job = await this.jobRepo.findOne({ where: { jobId } });
    if (job && job.status === 'running') {
      job.status = 'cancelled';
      job.completedAt = new Date();
      await this.jobRepo.save(job);
    }
  }

  async retryJob(jobId: string): Promise<SyncJob> {
    const job = await this.jobRepo.findOne({ where: { jobId } });
    if (!job) throw new Error(`Job ${jobId} not found`);

    if (job.retryCount >= job.maxRetries) {
      throw new Error('Max retries exceeded');
    }

    job.status = 'pending';
    job.retryCount++;
    job.errorMessage = null;
    job.startedAt = null;
    job.completedAt = null;
    job.scheduledAt = new Date();
    await this.jobRepo.save(job);

    await this.syncQueue.add('execute-sync', { jobId }, { delay: 5000 * job.retryCount });

    return job;
  }

  async getJob(jobId: string): Promise<SyncJob | null> {
    return this.jobRepo.findOne({ where: { jobId } });
  }

  async getJobs(tenantId: string, filters: { integrationId?: string; status?: string; type?: string } = {}): Promise<SyncJob[]> {
    const query = this.jobRepo.createQueryBuilder('j')
      .where('j.tenantId = :tenantId', { tenantId });

    if (filters.integrationId) query.andWhere('j.integrationId = :integrationId', { integrationId: filters.integrationId });
    if (filters.status) query.andWhere('j.status = :status', { status: filters.status });
    if (filters.type) query.andWhere('j.type = :type', { type: filters.type });

    return query.orderBy('j.createdAt', 'DESC').limit(100).getMany();
  }

  async getJobLogs(jobId: string, limit: number = 100): Promise<SyncLog[]> {
    return this.logRepo.find({
      where: { jobId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async getSyncStats(tenantId: string, timeRange?: { start: Date; end: Date }): Promise<any> {
    const where: any = { tenantId };
    if (timeRange) where.createdAt = Between(timeRange.start, timeRange.end);

    const jobs = await this.jobRepo.find({ where });

    return {
      total: jobs.length,
      byStatus: jobs.reduce((acc, j) => { acc[j.status] = (acc[j.status] || 0) + 1; return acc; }, {} as Record<string, number>),
      byType: jobs.reduce((acc, j) => { acc[j.type] = (acc[j.type] || 0) + 1; return acc; }, {} as Record<string, number>),
      totalRecords: jobs.reduce((sum, j) => sum + j.recordsProcessed, 0),
      successRate: jobs.length > 0 ? jobs.filter(j => j.status === 'completed').length / jobs.length : 0,
      averageDuration: jobs.length > 0 ? jobs.reduce((sum, j) => sum + (j.completedAt && j.startedAt ? j.completedAt.getTime() - j.startedAt.getTime() : 0), 0) / jobs.length : 0,
    };
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async processScheduledSyncs(): Promise<void> {
    const now = new Date();
    const dueJobs = await this.jobRepo.find({
      where: { status: 'pending', scheduledAt: LessThan(now) },
      take: 50,
    });

    for (const job of dueJobs) {
      if (job.type !== 'manual') {
        await this.syncQueue.add('execute-sync', { jobId: job.jobId });
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupStaleJobs(): Promise<void> {
    const staleThreshold = new Date(Date.now() - 3600000);
    const staleJobs = await this.jobRepo.find({
      where: { status: 'running', startedAt: LessThan(staleThreshold) },
    });

    for (const job of staleJobs) {
      job.status = 'failed';
      job.errorMessage = 'Job timed out';
      job.completedAt = new Date();
      await this.jobRepo.save(job);
      
      await this.logSync(job.jobId, job.integrationId, job.tenantId, 'error', 'Job timed out', {});
    }
  }

  /** Normalizes the free-form SyncJob.status column to the SyncResult union. */
  private toSyncResultStatus(status: string): SyncResult['status'] {
    switch (status) {
      case 'completed':
        return 'completed';
      case 'failed':
        return 'failed';
      case 'cancelled':
        return 'cancelled';
      default:
        return 'partial';
    }
  }

  private async logSync(jobId: string, integrationId: string, tenantId: string, level: string, message: string, details: any): Promise<void> {
    await this.logRepo.save(this.logRepo.create({
      logId: crypto.randomUUID(),
      jobId,
      integrationId,
      tenantId,
      level,
      message,
      details,
    }));
  }
}

interface SyncStrategy {
  sync(context: SyncContext): Promise<SyncResult>;
}

interface SyncContext {
  job: SyncJob;
  integration: Integration;
  connection: Connection;
  connector: Connector;
  abortSignal: AbortSignal;
  onProgress: (processed: number, succeeded: number, failed: number, errors: any[]) => Promise<void>;
}

class RestSyncStrategy implements SyncStrategy {
  constructor(private readonly service: SyncOrchestrationService) {}

  async sync(context: SyncContext): Promise<SyncResult> {
    const { job, connection, connector, abortSignal, onProgress } = context;
    const credentials = await this.service.connectionManager.getDecryptedCredentials(connection.connectionId);
    const baseUrl = connection.configuration?.baseUrl || connector.configSchema?.properties?.baseUrl?.default;
    
    if (!baseUrl) throw new Error('Base URL not configured');

    let recordsProcessed = 0;
    let recordsSucceeded = 0;
    let recordsFailed = 0;
    const errors: any[] = [];

    const endpoints = connector.capabilities?.endpoints || [];
    const batchSize = 100;

    for (const endpoint of endpoints) {
      if (abortSignal.aborted) break;

      let hasMore = true;
      let page = 1;

      while (hasMore && !abortSignal.aborted) {
        try {
          const response = await this.fetchPage(baseUrl, endpoint, credentials, page, batchSize, job.filters);
          const records = response.data || [];

          for (const record of records) {
            if (abortSignal.aborted) break;

            try {
              await this.processRecord(record, context);
              recordsSucceeded++;
            } catch (error) {
              recordsFailed++;
              errors.push({ record, error: error.message });
            }
            recordsProcessed++;

            if (recordsProcessed % batchSize === 0) {
              await onProgress(recordsProcessed, recordsSucceeded, recordsFailed, errors);
            }
          }

          hasMore = response.hasMore || records.length === batchSize;
          page++;
        } catch (error) {
          errors.push({ endpoint, error: error.message });
          recordsFailed += batchSize;
          recordsProcessed += batchSize;
          break;
        }
      }
    }

    await onProgress(recordsProcessed, recordsSucceeded, recordsFailed, errors);

    return {
      jobId: job.jobId,
      status: recordsFailed > 0 ? 'partial' : 'completed',
      recordsProcessed,
      recordsSucceeded,
      recordsFailed,
      durationMs: Date.now() - (job.startedAt ? job.startedAt.getTime() : Date.now()),
      errors,
    };
  }

  private async fetchPage(baseUrl: string, endpoint: any, credentials: any, page: number, limit: number, filters: any): Promise<any> {
    await new Promise(resolve => setTimeout(resolve, 100));
    return { data: Array.from({ length: Math.min(limit, 10) }, (_, i) => ({ id: `${page}-${i}`, name: `Record ${page}-${i}` })), hasMore: page < 3 };
  }

  private async processRecord(record: any, context: SyncContext): Promise<void> {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}

class GraphQLSyncStrategy implements SyncStrategy {
  constructor(private readonly service: SyncOrchestrationService) {}

  async sync(context: SyncContext): Promise<SyncResult> {
    return {
      jobId: context.job.jobId,
      status: 'completed',
      recordsProcessed: 0,
      recordsSucceeded: 0,
      recordsFailed: 0,
      durationMs: 0,
      errors: [],
    };
  }
}

class DatabaseSyncStrategy implements SyncStrategy {
  constructor(private readonly service: SyncOrchestrationService) {}

  async sync(context: SyncContext): Promise<SyncResult> {
    return {
      jobId: context.job.jobId,
      status: 'completed',
      recordsProcessed: 0,
      recordsSucceeded: 0,
      recordsFailed: 0,
      durationMs: 0,
      errors: [],
    };
  }
}

class FileSyncStrategy implements SyncStrategy {
  constructor(private readonly service: SyncOrchestrationService) {}

  async sync(context: SyncContext): Promise<SyncResult> {
    return {
      jobId: context.job.jobId,
      status: 'completed',
      recordsProcessed: 0,
      recordsSucceeded: 0,
      recordsFailed: 0,
      durationMs: 0,
      errors: [],
    };
  }
}

class WebhookSyncStrategy implements SyncStrategy {
  constructor(private readonly service: SyncOrchestrationService) {}

  async sync(context: SyncContext): Promise<SyncResult> {
    return {
      jobId: context.job.jobId,
      status: 'completed',
      recordsProcessed: 0,
      recordsSucceeded: 0,
      recordsFailed: 0,
      durationMs: 0,
      errors: [],
    };
  }
}

class SFTPSyncStrategy implements SyncStrategy {
  constructor(private readonly service: SyncOrchestrationService) {}

  async sync(context: SyncContext): Promise<SyncResult> {
    return {
      jobId: context.job.jobId,
      status: 'completed',
      recordsProcessed: 0,
      recordsSucceeded: 0,
      recordsFailed: 0,
      durationMs: 0,
      errors: [],
    };
  }
}

import * as crypto from 'crypto';
import { LessThan } from 'typeorm';