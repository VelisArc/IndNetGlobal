import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { ErpWebhook, WebhookEventType, WebhookStatus } from '../entities/erp-webhook.entity';
import { ErpIntegration } from '../entities/erp-integration.entity';
import { ErpSyncJob, SyncJobStatus, SyncDirection, SyncEntityType } from '../entities/erp-sync-job.entity';
import { ErpSyncService } from './erp-sync.service';

export interface WebhookDeliveryResult {
  success: boolean;
  statusCode?: number;
  responseTimeMs: number;
  error?: string;
}

export interface WebhookPayload {
  eventType: WebhookEventType;
  integrationId: string;
  organizationId: string;
  timestamp: string;
  data: any;
  metadata?: Record<string, any>;
}

@Injectable()
export class ErpWebhookService {
  private readonly logger = new Logger(ErpWebhookService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(ErpWebhook)
    private readonly webhookRepo: Repository<ErpWebhook>,
    @InjectRepository(ErpIntegration)
    private readonly integrationRepo: Repository<ErpIntegration>,
    @InjectRepository(ErpSyncJob)
    private readonly syncJobRepo: Repository<ErpSyncJob>,
    private readonly syncService: ErpSyncService,
  ) {}

  async registerWebhook(data: {
    integrationId: string;
    organizationId: string;
    webhookName: string;
    eventType: WebhookEventType;
    callbackUrl: string;
    secret?: string;
    headers?: Record<string, string>;
    retryPolicy?: ErpWebhook['retry_policy'];
    filterConditions?: Record<string, any>;
    payloadTemplate?: string;
  }): Promise<ErpWebhook> {
    const webhook = this.webhookRepo.create({
      ...data,
      status: WebhookStatus.PENDING_VERIFICATION,
      delivery_stats: {
        total_deliveries: 0,
        successful_deliveries: 0,
        failed_deliveries: 0,
        avg_response_time_ms: 0,
      },
    });
    return this.webhookRepo.save(webhook);
  }

  async getWebhook(id: string): Promise<ErpWebhook | null> {
    return this.webhookRepo.findOne({
      where: { id },
      relations: ['integration', 'organization'],
    });
  }

  async getWebhooks(integrationId: string, filters?: {
    eventType?: WebhookEventType;
    status?: WebhookStatus;
    isActive?: boolean;
  }): Promise<ErpWebhook[]> {
    const query = this.webhookRepo.createQueryBuilder('webhook')
      .where('webhook.integration_id = :integrationId', { integrationId })
      .leftJoinAndSelect('webhook.integration', 'integration')
      .leftJoinAndSelect('webhook.organization', 'organization');

    if (filters?.eventType) query.andWhere('webhook.event_type = :eventType', { eventType: filters.eventType });
    if (filters?.status) query.andWhere('webhook.status = :status', { status: filters.status });
    if (filters?.isActive !== undefined) query.andWhere('webhook.is_active = :isActive', { isActive: filters.isActive });

    return query.orderBy('webhook.created_at', 'DESC').getMany();
  }

  async updateWebhook(id: string, data: Partial<ErpWebhook>): Promise<ErpWebhook | null> {
    await this.webhookRepo.update(id, data);
    return this.webhookRepo.findOne({ where: { id } });
  }

  async deleteWebhook(id: string): Promise<void> {
    await this.webhookRepo.delete(id);
  }

  async verifyWebhook(id: string): Promise<{ success: boolean; message: string }> {
    const webhook = await this.getWebhook(id);
    if (!webhook) {
      return { success: false, message: 'Webhook not found' };
    }

    try {
      const response = await fetch(webhook.callback_url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...webhook.headers,
        },
        body: JSON.stringify({
          type: 'verification',
          webhook_id: webhook.id,
          event_type: webhook.event_type,
          timestamp: new Date().toISOString(),
          challenge: `verify_${Date.now()}`,
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (response.ok) {
        webhook.status = WebhookStatus.ACTIVE;
        webhook.verified_at = new Date();
        await this.webhookRepo.save(webhook);
        return { success: true, message: 'Webhook verified successfully' };
      } else {
        webhook.status = WebhookStatus.FAILED;
        webhook.last_failure_reason = `Verification failed: HTTP ${response.status}`;
        await this.webhookRepo.save(webhook);
        return { success: false, message: `Verification failed: HTTP ${response.status}` };
      }
    } catch (error) {
      webhook.status = WebhookStatus.FAILED;
      webhook.last_failure_reason = `Verification failed: ${error.message}`;
      await this.webhookRepo.save(webhook);
      return { success: false, message: `Verification failed: ${error.message}` };
    }
  }

  async testWebhook(id: string, testPayload?: any): Promise<WebhookDeliveryResult> {
    const webhook = await this.getWebhook(id);
    if (!webhook) {
      return { success: false, responseTimeMs: 0, error: 'Webhook not found' };
    }

    const payload = testPayload || {
      type: 'test',
      webhook_id: webhook.id,
      event_type: webhook.event_type,
      timestamp: new Date().toISOString(),
      data: { message: 'Test payload from IndNetGlobal' },
    };

    return this.deliverWebhook(webhook, payload);
  }

  async handleIncomingWebhook(
    integrationId: string,
    eventType: WebhookEventType,
    payload: any,
    headers: Record<string, string>
  ): Promise<{ processed: boolean; syncJobId?: string }> {
    const integration = await this.integrationRepo.findOne({ where: { id: integrationId } });
    if (!integration) {
      this.logger.warn(`Integration ${integrationId} not found for webhook`);
      return { processed: false };
    }

    // Verify signature if secret is configured
    const webhooks = await this.webhookRepo.find({
      where: {
        integration_id: integrationId,
        event_type: eventType,
        is_active: true,
        status: WebhookStatus.ACTIVE,
      },
    });

    if (webhooks.length === 0) {
      this.logger.log(`No active webhooks for ${eventType} on integration ${integrationId}`);
      return { processed: false };
    }

    // Process each matching webhook
    for (const webhook of webhooks) {
      // Check filter conditions
      if (webhook.filter_conditions && !this.matchFilters(payload, webhook.filter_conditions)) {
        continue;
      }

      // Verify secret if provided
      if (webhook.secret && !this.verifySignature(payload, headers, webhook.secret)) {
        this.logger.warn(`Invalid signature for webhook ${webhook.id}`);
        continue;
      }

      // Prepare payload
      let finalPayload = payload;
      if (webhook.payload_template) {
        finalPayload = this.renderTemplate(webhook.payload_template, payload);
      }

      // Deliver to callback URL
      await this.deliverWebhook(webhook, finalPayload);
    }

    // Trigger sync job if configured
    const syncJobId = await this.triggerSyncFromWebhook(integrationId, eventType, payload);

    return { processed: true, syncJobId };
  }

  private async triggerSyncFromWebhook(
    integrationId: string,
    eventType: WebhookEventType,
    payload: any
  ): Promise<string | undefined> {
    const integration = await this.integrationRepo.findOne({ where: { id: integrationId } });
    if (!integration || integration.sync_config.schedule !== 'real_time') {
      return undefined;
    }

    // Map event type to entity type
    const entityTypeMap: Record<WebhookEventType, SyncEntityType> = {
      [WebhookEventType.PRODUCT_CREATED]: SyncEntityType.PRODUCT,
      [WebhookEventType.PRODUCT_UPDATED]: SyncEntityType.PRODUCT,
      [WebhookEventType.PRODUCT_DELETED]: SyncEntityType.PRODUCT,
      [WebhookEventType.CUSTOMER_CREATED]: SyncEntityType.CUSTOMER,
      [WebhookEventType.CUSTOMER_UPDATED]: SyncEntityType.CUSTOMER,
      [WebhookEventType.CUSTOMER_DELETED]: SyncEntityType.CUSTOMER,
      [WebhookEventType.SALES_ORDER_CREATED]: SyncEntityType.SALES_ORDER,
      [WebhookEventType.SALES_ORDER_UPDATED]: SyncEntityType.SALES_ORDER,
      [WebhookEventType.SALES_ORDER_CANCELLED]: SyncEntityType.SALES_ORDER,
      [WebhookEventType.PURCHASE_ORDER_CREATED]: SyncEntityType.PURCHASE_ORDER,
      [WebhookEventType.PURCHASE_ORDER_UPDATED]: SyncEntityType.PURCHASE_ORDER,
      [WebhookEventType.INVOICE_CREATED]: SyncEntityType.INVOICE,
      [WebhookEventType.INVOICE_UPDATED]: SyncEntityType.INVOICE,
      [WebhookEventType.PAYMENT_RECEIVED]: SyncEntityType.PAYMENT,
      [WebhookEventType.INVENTORY_CHANGED]: SyncEntityType.INVENTORY,
      [WebhookEventType.SHIPMENT_CREATED]: SyncEntityType.SHIPMENT,
      [WebhookEventType.SHIPMENT_UPDATED]: SyncEntityType.SHIPMENT,
    };

    const entityType = entityTypeMap[eventType];
    if (!entityType) return undefined;

    // Check if this entity type is enabled for sync
    if (!integration.sync_config.enabled_entities.includes(entityType)) {
      return undefined;
    }

    // Create and execute sync job
    const job = await this.syncService.createSyncJob({
      integrationId,
      organizationId: integration.organization_id,
      jobName: `Real-time sync: ${eventType}`,
      direction: SyncDirection.ERP_TO_PLATFORM,
      entityType,
      entityFilter: { ids: [payload.id] }, // Sync only the changed record
      triggeredBy: 'webhook',
      isIncremental: true,
    });

    // Execute immediately
    this.syncService.executeSyncJob(job.id).catch(err => {
      this.logger.error(`Real-time sync job ${job.id} failed: ${err.message}`);
    });

    return job.id;
  }

  private async deliverWebhook(webhook: ErpWebhook, payload: any): Promise<WebhookDeliveryResult> {
    const retryPolicy = webhook.retry_policy || {
      max_retries: 3,
      retry_intervals: [60, 300, 900],
      backoff_multiplier: 2,
    };

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= retryPolicy.max_retries; attempt++) {
      const startTime = Date.now();
      try {
        const response = await fetch(webhook.callback_url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...webhook.headers,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(30000),
        });

        const responseTime = Date.now() - startTime;

        if (response.ok) {
          // Update delivery stats
          webhook.delivery_stats = {
            total_deliveries: (webhook.delivery_stats?.total_deliveries || 0) + 1,
            successful_deliveries: (webhook.delivery_stats?.successful_deliveries || 0) + 1,
            failed_deliveries: webhook.delivery_stats?.failed_deliveries || 0,
            last_delivery_at: new Date(),
            last_success_at: new Date(),
            avg_response_time_ms: Math.round(
              ((webhook.delivery_stats?.avg_response_time_ms || 0) * (webhook.delivery_stats?.total_deliveries || 0) + responseTime) /
              ((webhook.delivery_stats?.total_deliveries || 0) + 1)
            ),
          };
          webhook.consecutive_failures = 0;
          await this.webhookRepo.save(webhook);
          return { success: true, statusCode: response.status, responseTimeMs: responseTime };
        } else {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
      } catch (error) {
        lastError = error as Error;
        this.logger.warn(`Webhook ${webhook.id} delivery attempt ${attempt + 1} failed: ${error.message}`);

        if (attempt < retryPolicy.max_retries) {
          const delay = retryPolicy.retry_intervals[attempt] || retryPolicy.retry_intervals[retryPolicy.retry_intervals.length - 1];
          await new Promise(resolve => setTimeout(resolve, delay * 1000));
        }
      }
    }

    // All retries failed
    webhook.delivery_stats = {
      total_deliveries: (webhook.delivery_stats?.total_deliveries || 0) + 1,
      successful_deliveries: webhook.delivery_stats?.successful_deliveries || 0,
      failed_deliveries: (webhook.delivery_stats?.failed_deliveries || 0) + 1,
      last_delivery_at: new Date(),
      last_failure_at: new Date(),
      avg_response_time_ms: webhook.delivery_stats?.avg_response_time_ms || 0,
    };
    webhook.consecutive_failures += 1;
    webhook.last_failure_reason = lastError?.message || 'Unknown error';

    if (webhook.consecutive_failures >= webhook.max_consecutive_failures) {
      webhook.status = WebhookStatus.FAILED;
      webhook.is_active = false;
    }

    await this.webhookRepo.save(webhook);
    return { success: false, responseTimeMs: 0, error: lastError?.message || 'Max retries exceeded' };
  }

  private matchFilters(payload: any, filters: Record<string, any>): boolean {
    for (const [key, expected] of Object.entries(filters)) {
      const actual = this.getNestedValue(payload, key);
      if (Array.isArray(expected)) {
        if (!expected.includes(actual)) return false;
      } else if (actual !== expected) {
        return false;
      }
    }
    return true;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private verifySignature(payload: any, headers: Record<string, string>, secret: string): boolean {
    // Verify HMAC signature
    const signature = headers['x-signature'] || headers['x-hub-signature'] || headers['x-webhook-signature'];
    if (!signature) return false;

    // In production, use crypto.createHmac
    const expectedSignature = this.generateSignature(JSON.stringify(payload), secret);
    return signature === expectedSignature;
  }

  private generateSignature(payload: string, secret: string): string {
    // Simplified - would use crypto in production
    return `sha256=${Buffer.from(payload + secret).toString('base64')}`;
  }

  private renderTemplate(template: string, data: any): any {
    try {
      return JSON.parse(template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
        const value = this.getNestedValue(data, key);
        return value !== undefined ? JSON.stringify(value) : 'null';
      }));
    } catch {
      return data;
    }
  }

  async getWebhookStats(integrationId: string): Promise<{
    totalWebhooks: number;
    activeWebhooks: number;
    failedWebhooks: number;
    totalDeliveries: number;
    successfulDeliveries: number;
    failedDeliveries: number;
    avgResponseTimeMs: number;
    byEventType: Record<string, number>;
  }> {
    const webhooks = await this.webhookRepo.find({
      where: { integration_id: integrationId },
    });

    const stats = {
      totalWebhooks: webhooks.length,
      activeWebhooks: 0,
      failedWebhooks: 0,
      totalDeliveries: 0,
      successfulDeliveries: 0,
      failedDeliveries: 0,
      avgResponseTimeMs: 0,
      byEventType: {} as Record<string, number>,
    };

    let totalResponseTime = 0;
    let deliveryCount = 0;

    for (const webhook of webhooks) {
      if (webhook.is_active) stats.activeWebhooks++;
      if (webhook.status === WebhookStatus.FAILED) stats.failedWebhooks++;

      stats.byEventType[webhook.event_type] = (stats.byEventType[webhook.event_type] || 0) + 1;

      if (webhook.delivery_stats) {
        stats.totalDeliveries += webhook.delivery_stats.total_deliveries || 0;
        stats.successfulDeliveries += webhook.delivery_stats.successful_deliveries || 0;
        stats.failedDeliveries += webhook.delivery_stats.failed_deliveries || 0;
        totalResponseTime += webhook.delivery_stats.avg_response_time_ms * (webhook.delivery_stats.total_deliveries || 0);
        deliveryCount += webhook.delivery_stats.total_deliveries || 0;
      }
    }

    stats.avgResponseTimeMs = deliveryCount > 0 ? Math.round(totalResponseTime / deliveryCount) : 0;

    return stats;
  }

  async retryFailedDeliveries(integrationId: string): Promise<number> {
    const webhooks = await this.webhookRepo.find({
      where: {
        integration_id: integrationId,
        status: WebhookStatus.FAILED,
        is_active: true,
      },
    });

    let retried = 0;
    for (const webhook of webhooks) {
      // Reset failure count and status
      webhook.consecutive_failures = 0;
      webhook.status = WebhookStatus.ACTIVE;
      webhook.last_failure_reason = null;
      await this.webhookRepo.save(webhook);
      retried++;
    }

    return retried;
  }

  async pauseWebhook(id: string): Promise<ErpWebhook | null> {
    const webhook = await this.getWebhook(id);
    if (!webhook) return null;

    webhook.is_active = false;
    return this.webhookRepo.save(webhook);
  }

  async resumeWebhook(id: string): Promise<ErpWebhook | null> {
    const webhook = await this.getWebhook(id);
    if (!webhook) return null;

    webhook.is_active = true;
    if (webhook.status === WebhookStatus.FAILED) {
      webhook.status = WebhookStatus.ACTIVE;
      webhook.consecutive_failures = 0;
    }
    return this.webhookRepo.save(webhook);
  }
}