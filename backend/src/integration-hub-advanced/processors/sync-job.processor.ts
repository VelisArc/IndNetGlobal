import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { SyncOrchestrationService } from '../services/sync-orchestration.service';

@Processor('sync-jobs')
@Injectable()
export class SyncJobProcessor extends WorkerHost {
  private readonly logger = new Logger(SyncJobProcessor.name);

  constructor(
    private readonly syncService: SyncOrchestrationService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    this.logger.debug(`Processing sync job ${job.id} of type ${job.name}`);

    switch (job.name) {
      case 'execute-sync':
        return this.executeSync(job);
      case 'retry-failed':
        return this.retryFailed(job);
      case 'cleanup-stale':
        return this.cleanupStale(job);
      default:
        this.logger.warn(`Unknown job type: ${job.name}`);
        return { status: 'unknown_job_type' };
    }
  }

  private async executeSync(job: Job): Promise<any> {
    const { jobId } = job.data;
    this.logger.log(`Executing sync job ${jobId}`);

    const result = await this.syncService.executeSync(jobId);

    return result;
  }

  private async retryFailed(job: Job): Promise<any> {
    const { jobId } = job.data;
    this.logger.log(`Retrying failed sync job ${jobId}`);

    const retriedJob = await this.syncService.retryJob(jobId);
    await this.executeSync({ data: { jobId: retriedJob.jobId } } as Job);

    return { status: 'retried', jobId };
  }

  private async cleanupStale(job: Job): Promise<any> {
    this.logger.log('Cleaning up stale sync jobs');
    // The cleanup is handled by the cron job in the service
    return { status: 'cleanup_triggered' };
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.debug(`Sync job ${job.id} completed`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, err: Error) {
    this.logger.error(`Sync job ${job.id} failed:`, err);
  }
}