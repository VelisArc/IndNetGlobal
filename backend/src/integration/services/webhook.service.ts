import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { WebhookEntity, WebhookEvent, WebhookStatus } from '../entities/webhook.entity';
import { WebhookEventEntity, WebhookEventStatus } from '../entities/webhook-event.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

interface DeliveryOptions {
  maxRetries?: number;
  retryDelay?: number;
  backoffMultiplier?: number;
  timeout?: number;
}

@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);
  private deliveryQueue: Array<{ event: WebhookEventEntity; options: DeliveryOptions }> = [];
  private isProcessing = false;

  constructor(
    @InjectRepository(WebhookEntity)
    private readonly webhookRepo: Repository<WebhookEntity>,
    @InjectRepository(WebhookEventEntity)
    private readonly eventRepo: Repository<WebhookEventEntity>,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  queueDelivery(event: WebhookEventEntity, options?: DeliveryOptions): void {
    this.deliveryQueue.push({ event, options: options || {} });
    this.processQueue();
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessing || this.deliveryQueue.length === 0) return;

    this.isProcessing = true;

    while (this.deliveryQueue.length > 0) {
      const { event, options } = this.deliveryQueue.shift()!;
      await this.deliver(event, options);
    }

    this.isProcessing = false;
  }

  async deliver(event: WebhookEventEntity, options?: DeliveryOptions): Promise<void> {
    const webhook = await this.webhookRepo.findOne({ where: { id: event.webhook_id } });
    if (!webhook) {
      this.logger.warn(`Webhook ${event.webhook_id} not found for event ${event.id}`);
      return;
    }

    if (webhook.status !== WebhookStatus.ACTIVE) {
      this.logger.debug(`Webhook ${webhook.id} not active, skipping delivery`);
      event.status = WebhookEventStatus.FAILED;
      event.error_message = 'Webhook not active';
      await this.eventRepo.save(event);
      return;
    }

    const maxRetries = options?.maxRetries ?? webhook.retry_policy?.max_retries ?? 3;
    const retryDelay = options?.retryDelay ?? webhook.retry_policy?.retry_delay_seconds ?? 60;
    const backoffMultiplier = options?.backoffMultiplier ?? webhook.retry_policy?.backoff_multiplier ?? 2;
    const timeout = options?.timeout ?? webhook.timeout_seconds ?? 30;

    event.attempt += 1;
    event.max_attempts = maxRetries;
    event.status = WebhookEventStatus.RETRYING;
    await this.eventRepo.save(event);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout * 1000);

      const response = await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'IndNetGlobal-Webhook/1.0',
          'X-Webhook-Event': event.event_type,
          'X-Webhook-ID': event.id,
          'X-Webhook-Timestamp': new Date().toISOString(),
          ...webhook.headers,
        },
        body: JSON.stringify(event.payload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      event.response_status = response.status;
      event.response_body = await response.text();

      if (response.ok) {
        event.status = WebhookEventStatus.DELIVERED;
        event.delivered_at = new Date();
        await this.webhookRepo.update(webhook.id, {
          success_count: webhook.success_count + 1,
          last_success_at: new Date(),
          last_triggered_at: new Date(),
        });
      } else {
        throw new Error(`HTTP ${response.status}: ${event.response_body}`);
      }
    } catch (error) {
      event.error_message = error.message;
      event.response_status = 0;

      if (event.attempt < maxRetries) {
        const delay = retryDelay * Math.pow(backoffMultiplier, event.attempt - 1);
        event.next_retry_at = new Date(Date.now() + delay * 1000);
        event.status = WebhookEventStatus.RETRYING;
        this.logger.warn(`Webhook delivery failed (attempt ${event.attempt}/${maxRetries}), retrying in ${delay}s: ${error.message}`);
      } else {
        event.status = WebhookEventStatus.FAILED;
        await this.webhookRepo.update(webhook.id, {
          failure_count: webhook.failure_count + 1,
          last_failure_at: new Date(),
          last_error: error.message,
          status: webhook.failure_count + 1 >= 5 ? WebhookStatus.FAILED : webhook.status,
        });
        this.logger.error(`Webhook delivery failed permanently after ${maxRetries} attempts: ${error.message}`);
      }
    }

    await this.eventRepo.save(event);

    // Emit event for monitoring
    this.eventEmitter.emit('webhook.delivered', {
      event_id: event.id,
      webhook_id: webhook.id,
      status: event.status,
      attempt: event.attempt,
    });
  }

  matchesFilters(payload: Record<string, any>, filters: Record<string, any>): boolean {
    if (!filters || Object.keys(filters).length === 0) return true;

    for (const [key, expectedValue] of Object.entries(filters)) {
      const actualValue = this.getNestedValue(payload, key);

      if (Array.isArray(expectedValue)) {
        if (!expectedValue.includes(actualValue)) return false;
      } else if (typeof expectedValue === 'object' && expectedValue !== null) {
        if (expectedValue.eq !== undefined && actualValue !== expectedValue.eq) return false;
        if (expectedValue.ne !== undefined && actualValue === expectedValue.ne) return false;
        if (expectedValue.gt !== undefined && actualValue <= expectedValue.gt) return false;
        if (expectedValue.lt !== undefined && actualValue >= expectedValue.lt) return false;
        if (expectedValue.contains !== undefined && !String(actualValue).includes(String(expectedValue.contains))) return false;
        if (expectedValue.in !== undefined && !expectedValue.in.includes(actualValue)) return false;
      } else {
        if (actualValue !== expectedValue) return false;
      }
    }

    return true;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  async retryFailedEvents(webhookId: string): Promise<number> {
    const events = await this.eventRepo.find({
      where: {
        webhook_id: webhookId,
        status: In([WebhookEventStatus.FAILED, WebhookEventStatus.RETRYING]),
      },
      order: { created_at: 'ASC' },
    });

    let retried = 0;
    for (const event of events) {
      event.attempt = 0;
      event.status = WebhookEventStatus.PENDING;
      event.error_message = null;
      event.next_retry_at = null;
      await this.eventRepo.save(event);
      this.queueDelivery(event);
      retried++;
    }

    return retried;
  }

  async getDeliveryStats(webhookId: string, days = 30): Promise<{
    total: number;
    delivered: number;
    failed: number;
    pending: number;
    success_rate: number;
    avg_response_time: number;
  }> {
    const since = new Date(Date.now() - days * 86400000);

    const stats = await this.eventRepo
      .createQueryBuilder('event')
      .where('event.webhook_id = :webhookId', { webhookId })
      .andWhere('event.created_at >= :since', { since })
      .select('COUNT(*)', 'total')
      .addSelect('SUM(CASE WHEN event.status = :delivered THEN 1 ELSE 0 END)', 'delivered')
      .addSelect('SUM(CASE WHEN event.status = :failed THEN 1 ELSE 0 END)', 'failed')
      .addSelect('SUM(CASE WHEN event.status = :pending OR event.status = :retrying THEN 1 ELSE 0 END)', 'pending')
      .addSelect('AVG(event.duration_ms)', 'avg_duration')
      .setParameters({
        delivered: WebhookEventStatus.DELIVERED,
        failed: WebhookEventStatus.FAILED,
        pending: WebhookEventStatus.PENDING,
        retrying: WebhookEventStatus.RETRYING,
      })
      .getRawOne();

    const total = parseInt(stats?.total || '0');
    const delivered = parseInt(stats?.delivered || '0');
    const failed = parseInt(stats?.failed || '0');

    return {
      total,
      delivered,
      failed,
      pending: parseInt(stats?.pending || '0'),
      success_rate: total > 0 ? delivered / total : 0,
      avg_response_time: parseFloat(stats?.avg_duration || '0'),
    };
  }

  async cleanupOldEvents(days = 90): Promise<number> {
    const cutoff = new Date(Date.now() - days * 86400000);

    const result = await this.eventRepo
      .createQueryBuilder()
      .delete()
      .from(WebhookEventEntity)
      .where('created_at < :cutoff', { cutoff })
      .andWhere('status IN (:...statuses)', {
        statuses: [WebhookEventStatus.DELIVERED, WebhookEventStatus.FAILED],
      })
      .execute();

    return result.affected || 0;
  }
}