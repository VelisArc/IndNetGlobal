import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { WebhookManagerService } from '../services/webhook-manager.service';

@Processor('webhook-delivery')
@Injectable()
export class WebhookProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhookProcessor.name);

  constructor(
    private readonly webhookService: WebhookManagerService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    this.logger.debug(`Processing webhook delivery job ${job.id} of type ${job.name}`);

    switch (job.name) {
      case 'deliver-webhook':
        return this.deliverWebhook(job);
      case 'retry-delivery':
        return this.retryDelivery(job);
      case 'batch-deliver':
        return this.batchDeliver(job);
      default:
        this.logger.warn(`Unknown job type: ${job.name}`);
        return { status: 'unknown_job_type' };
    }
  }

  private async deliverWebhook(job: Job): Promise<any> {
    const result = await this.webhookService.deliverWebhook(job.data);
    return result;
  }

  private async retryDelivery(job: Job): Promise<any> {
    const { deliveryId } = job.data;
    this.logger.debug(`Retrying webhook delivery ${deliveryId}`);

    // The retry is handled by the webhook manager service
    return { status: 'retry_queued', deliveryId };
  }

  private async batchDeliver(job: Job): Promise<any> {
    const { deliveries } = job.data;
    this.logger.debug(`Batch delivering ${deliveries.length} webhooks`);

    const results = [];
    for (const delivery of deliveries) {
      const result = await this.webhookService.deliverWebhook(delivery);
      results.push(result);
    }

    return { status: 'batch_completed', results };
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.debug(`Webhook delivery job ${job.id} completed`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, err: Error) {
    this.logger.error(`Webhook delivery job ${job.id} failed:`, err);
  }
}