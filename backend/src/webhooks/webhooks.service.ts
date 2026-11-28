import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThan } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import {
  Webhook,
  WebhookEvent,
  WebhookStatus,
  WebhookCreateRequest,
  WebhookDelivery,
  DeliveryStatus,
} from './entities';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';
import * as crypto from 'crypto';

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);
  private deliveryQueue: Array<{ deliveryId: string; retryAt: Date }> = [];
  private processing = false;

  constructor(
    @InjectRepository(Webhook)
    private readonly webhookRepo: Repository<Webhook>,
    @InjectRepository(WebhookDelivery)
    private readonly deliveryRepo: Repository<WebhookDelivery>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService,
  ) {
    // Start delivery processor
    this.startDeliveryProcessor();
  }

  // ============================================================
  // Webhook Management
  // ============================================================

  async createWebhook(request: WebhookCreateRequest): Promise<Webhook> {
    // Validate target URL
    try {
      new URL(request.target_url);
    } catch {
      throw new BadRequestException('Invalid target_url');
    }

    // Generate secret if not provided
    const secret = request.secret || crypto.randomBytes(32).toString('hex');

    const webhook = this.webhookRepo.create({
      ...request,
      secret,
      status: WebhookStatus.ACTIVE,
      headers: request.headers || {},
      content_type: request.content_type || 'application/json',
      timeout_seconds: request.timeout_seconds || 30,
      max_retries: request.max_retries || 3,
      retry_delay_seconds: request.retry_delay_seconds || 60,
      verify_ssl: request.verify_ssl !== false,
      filter: request.filter || {},
      transformation: request.transformation || {},
    });

    return this.webhookRepo.save(webhook);
  }

  async getWebhook(organizationId: string, webhookId: string): Promise<Webhook> {
    const webhook = await this.webhookRepo.findOne({
      where: { id: webhookId, organization_id: organizationId },
    });
    if (!webhook) throw new NotFoundException('Webhook not found');
    return webhook;
  }

  async listWebhooks(
    organizationId: string,
    options: { status?: WebhookStatus; event?: WebhookEvent; page?: number; limit?: number } = {},
  ): Promise<{ items: Webhook[]; total: number }> {
    const qb = this.webhookRepo
      .createQueryBuilder('w')
      .where('w.organization_id = :orgId', { orgId: organizationId });

    if (options.status) qb.andWhere('w.status = :status', { status: options.status });
    if (options.event) qb.andWhere('w.event = :event', { event: options.event });

    qb.orderBy('w.created_at', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateWebhook(
    organizationId: string,
    webhookId: string,
    data: Partial<WebhookCreateRequest>,
  ): Promise<Webhook> {
    const webhook = await this.getWebhook(organizationId, webhookId);

    const allowedFields = [
      'name', 'description', 'target_url', 'headers', 'content_type',
      'timeout_seconds', 'max_retries', 'retry_delay_seconds', 'verify_ssl',
      'filter', 'transformation',
    ];

    for (const key of allowedFields) {
      if (data[key] !== undefined) {
        (webhook as any)[key] = data[key];
      }
    }

    if (data.target_url) {
      try {
        new URL(data.target_url);
      } catch {
        throw new BadRequestException('Invalid target_url');
      }
    }

    return this.webhookRepo.save(webhook);
  }

  async deleteWebhook(organizationId: string, webhookId: string): Promise<void> {
    const webhook = await this.getWebhook(organizationId, webhookId);
    webhook.status = WebhookStatus.DELETED;
    await this.webhookRepo.save(webhook);
  }

  async pauseWebhook(organizationId: string, webhookId: string, pausedBy: string, reason?: string): Promise<Webhook> {
    const webhook = await this.getWebhook(organizationId, webhookId);
    webhook.status = WebhookStatus.PAUSED;
    webhook.paused_at = new Date();
    webhook.paused_by = pausedBy;
    webhook.pause_reason = reason;
    return this.webhookRepo.save(webhook);
  }

  async resumeWebhook(organizationId: string, webhookId: string): Promise<Webhook> {
    const webhook = await this.getWebhook(organizationId, webhookId);
    webhook.status = WebhookStatus.ACTIVE;
    webhook.paused_at = null;
    webhook.paused_by = null;
    webhook.pause_reason = null;
    webhook.consecutive_failures = 0;
    return this.webhookRepo.save(webhook);
  }

  async rotateSecret(organizationId: string, webhookId: string): Promise<{ secret: string }> {
    const webhook = await this.getWebhook(organizationId, webhookId);
    const newSecret = crypto.randomBytes(32).toString('hex');
    webhook.secret = newSecret;
    await this.webhookRepo.save(webhook);
    return { secret: newSecret };
  }

  // ============================================================
  // Event Triggering
  // ============================================================

  async triggerEvent(
    organizationId: string,
    event: WebhookEvent,
    data: any,
    metadata?: { correlation_id?: string; causation_id?: string },
  ): Promise<{ triggered: number; queued: number }> {
    const webhooks = await this.webhookRepo.find({
      where: {
        organization_id: organizationId,
        event,
        status: WebhookStatus.ACTIVE,
      },
    });

    let triggered = 0;
    let queued = 0;

    for (const webhook of webhooks) {
      // Check filter conditions
      if (!this.matchesFilter(webhook.filter, data)) {
        continue;
      }

      // Create delivery record
      const delivery = this.deliveryRepo.create({
        organization_id: organizationId,
        webhook_id: webhook.id,
        event,
        attempt: 1,
        status: DeliveryStatus.PENDING,
        payload: data,
        request_headers: this.buildHeaders(webhook, data),
        request_body: JSON.stringify(this.transformPayload(webhook, data)),
      });

      await this.deliveryRepo.save(delivery);

      // Queue for delivery
      this.queueDelivery(delivery.id);
      queued++;
      triggered++;
    }

    return { triggered, queued };
  }

  async triggerEventForAllOrganizations(
    event: WebhookEvent,
    data: any,
    metadata?: { correlation_id?: string; causation_id?: string },
  ): Promise<{ organizations: number; total_webhooks: number }> {
    // Get all organizations with active webhooks for this event
    const webhooks = await this.webhookRepo
      .createQueryBuilder('w')
      .where('w.event = :event', { event })
      .andWhere('w.status = :status', { status: WebhookStatus.ACTIVE })
      .getMany();

    const orgIds = [...new Set(webhooks.map(w => w.organization_id))];
    let totalQueued = 0;

    for (const orgId of orgIds) {
      const result = await this.triggerEvent(orgId, event, data, metadata);
      totalQueued += result.queued;
    }

    return { organizations: orgIds.length, total_webhooks: totalQueued };
  }

  private matchesFilter(filter: Record<string, any>, data: any): boolean {
    if (!filter || Object.keys(filter).length === 0) return true;

    for (const [key, expectedValue] of Object.entries(filter)) {
      const actualValue = this.getNestedValue(data, key);
      if (actualValue === undefined) return false;

      if (typeof expectedValue === 'object' && expectedValue !== null) {
        // Support operators like $eq, $ne, $in, $nin, $gt, $gte, $lt, $lte, $contains
        if (expectedValue.$eq !== undefined && actualValue !== expectedValue.$eq) return false;
        if (expectedValue.$ne !== undefined && actualValue === expectedValue.$ne) return false;
        if (expectedValue.$in !== undefined && !expectedValue.$in.includes(actualValue)) return false;
        if (expectedValue.$nin !== undefined && expectedValue.$nin.includes(actualValue)) return false;
        if (expectedValue.$gt !== undefined && actualValue <= expectedValue.$gt) return false;
        if (expectedValue.$gte !== undefined && actualValue < expectedValue.$gte) return false;
        if (expectedValue.$lt !== undefined && actualValue >= expectedValue.$lt) return false;
        if (expectedValue.$lte !== undefined && actualValue > expectedValue.$lte) return false;
        if (expectedValue.$contains !== undefined && !String(actualValue).includes(expectedValue.$contains)) return false;
      } else if (actualValue !== expectedValue) {
        return false;
      }
    }

    return true;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private buildHeaders(webhook: Webhook, payload: any): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': webhook.content_type,
      'User-Agent': 'IndNetGlobal-Webhooks/1.0',
      'X-Webhook-ID': webhook.id,
      'X-Webhook-Event': webhook.event,
      'X-Webhook-Timestamp': new Date().toISOString(),
      'X-Webhook-Signature': this.generateSignature(webhook.secret, payload),
      ...webhook.headers,
    };
    return headers;
  }

  private generateSignature(secret: string, payload: any): string {
    const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
    return crypto.createHmac('sha256', secret).update(body).digest('hex');
  }

  private transformPayload(webhook: Webhook, payload: any): any {
    if (!webhook.transformation) return payload;

    // Simple field mapping
    if (webhook.transformation.mapping) {
      const transformed: Record<string, any> = {};
      for (const [targetKey, sourcePath] of Object.entries(webhook.transformation.mapping)) {
        transformed[targetKey] = this.getNestedValue(payload, sourcePath);
      }
      return transformed;
    }

    // Template-based transformation (simplified)
    if (webhook.transformation.template) {
      // In production, use Handlebars or similar
      return payload;
    }

    return payload;
  }

  // ============================================================
  // Delivery Processing
  // ============================================================

  private queueDelivery(deliveryId: string, delayMs: number = 0): void {
    const retryAt = new Date(Date.now() + delayMs);
    this.deliveryQueue.push({ deliveryId, retryAt });
    this.deliveryQueue.sort((a, b) => a.retryAt.getTime() - b.retryAt.getTime());
  }

  private startDeliveryProcessor(): void {
    setInterval(() => this.processDeliveryQueue(), 5000);
  }

  private async processDeliveryQueue(): Promise<void> {
    if (this.processing || this.deliveryQueue.length === 0) return;

    this.processing = true;

    const now = new Date();
    const dueDeliveries = this.deliveryQueue.filter(d => d.retryAt <= now);
    this.deliveryQueue = this.deliveryQueue.filter(d => d.retryAt > now);

    for (const { deliveryId } of dueDeliveries.slice(0, 10)) {
      await this.processDelivery(deliveryId);
    }

    this.processing = false;
  }

  private async processDelivery(deliveryId: string): Promise<void> {
    const delivery = await this.deliveryRepo.findOne({
      where: { id: deliveryId },
      relations: ['webhook'],
    });

    if (!delivery) return;
    if (delivery.status !== DeliveryStatus.PENDING && delivery.status !== DeliveryStatus.RETRYING) return;

    const webhook = delivery.webhook;
    const startTime = Date.now();

    try {
      delivery.status = DeliveryStatus.SENT;
      await this.deliveryRepo.save(delivery);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), webhook.timeout_seconds * 1000);

      const response = await fetch(webhook.target_url, {
        method: 'POST',
        headers: delivery.request_headers,
        body: delivery.request_body,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const responseBody = await response.text();
      const durationMs = Date.now() - startTime;

      delivery.duration_ms = durationMs;
      delivery.response_status = response.status;
      delivery.response_headers = Object.fromEntries(response.headers.entries());
      delivery.response_body = responseBody;

      if (response.ok) {
        delivery.status = DeliveryStatus.SUCCESS;
        delivery.completed_at = new Date();

        // Update webhook stats
        webhook.total_deliveries++;
        webhook.successful_deliveries++;
        webhook.consecutive_failures = 0;
        webhook.last_success_at = new Date();
        webhook.last_triggered_at = new Date();
      } else {
        throw new Error(`HTTP ${response.status}: ${responseBody}`);
      }
    } catch (error) {
      const durationMs = Date.now() - startTime;
      delivery.duration_ms = durationMs;
      delivery.error = error.message;
      delivery.attempt++;

      if (delivery.attempt >= webhook.max_retries) {
        delivery.status = DeliveryStatus.ABANDONED;
        delivery.completed_at = new Date();

        webhook.total_deliveries++;
        webhook.failed_deliveries++;
        webhook.consecutive_failures++;
        webhook.last_failure_at = new Date();
        webhook.last_error = error.message;

        // Pause webhook after too many consecutive failures
        if (webhook.consecutive_failures >= 10) {
          webhook.status = WebhookStatus.PAUSED;
          webhook.paused_at = new Date();
          webhook.pause_reason = 'Too many consecutive failures';
        }
      } else {
        delivery.status = DeliveryStatus.RETRYING;
        const delay = webhook.retry_delay_seconds * 1000 * Math.pow(2, delivery.attempt - 1); // Exponential backoff
        this.queueDelivery(delivery.id, delay);
      }
    } finally {
      await this.deliveryRepo.save(delivery);
      await this.webhookRepo.save(webhook);
    }
  }

  // ============================================================
  // Delivery History
  // ============================================================

  async getDeliveryHistory(
    organizationId: string,
    webhookId?: string,
    options: { status?: DeliveryStatus; event?: WebhookEvent; from?: Date; to?: Date; page?: number; limit?: number } = {},
  ): Promise<{ items: WebhookDelivery[]; total: number }> {
    const qb = this.deliveryRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (webhookId) qb.andWhere('d.webhook_id = :webhookId', { webhookId });
    if (options.status) qb.andWhere('d.status = :status', { status: options.status });
    if (options.event) qb.andWhere('d.event = :event', { event: options.event });
    if (options.from) qb.andWhere('d.created_at >= :from', { from: options.from });
    if (options.to) qb.andWhere('d.created_at <= :to', { to: options.to });

    qb.orderBy('d.created_at', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 50))
      .take(options.limit || 50);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getDeliveryStats(
    organizationId: string,
    webhookId?: string,
    from?: Date,
    to?: Date,
  ): Promise<{
    total: number;
    successful: number;
    failed: number;
    pending: number;
    retrying: number;
    abandoned: number;
    success_rate: number;
    avg_duration_ms: number;
    by_status: Record<string, number>;
    by_event: Record<string, number>;
    timeline: Array<{ date: string; total: number; successful: number; failed: number }>;
  }> {
    const qb = this.deliveryRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (webhookId) qb.andWhere('d.webhook_id = :webhookId', { webhookId });
    if (from) qb.andWhere('d.created_at >= :from', { from });
    if (to) qb.andWhere('d.created_at <= :to', { to });

    const deliveries = await qb.getMany();

    const stats = {
      total: deliveries.length,
      successful: 0,
      failed: 0,
      pending: 0,
      retrying: 0,
      abandoned: 0,
      success_rate: 0,
      avg_duration_ms: 0,
      by_status: {} as Record<string, number>,
      by_event: {} as Record<string, number>,
      timeline: [] as Array<{ date: string; total: number; successful: number; failed: number }>,
    };

    const dailyStats = new Map<string, { total: number; successful: number; failed: number }>();
    let totalDuration = 0;
    let completedCount = 0;

    for (const d of deliveries) {
      stats.by_status[d.status] = (stats.by_status[d.status] || 0) + 1;
      stats.by_event[d.event] = (stats.by_event[d.event] || 0) + 1;

      switch (d.status) {
        case DeliveryStatus.SUCCESS:
          stats.successful++;
          break;
        case DeliveryStatus.FAILED:
        case DeliveryStatus.ABANDONED:
          stats.failed++;
          break;
        case DeliveryStatus.PENDING:
          stats.pending++;
          break;
        case DeliveryStatus.RETRYING:
          stats.retrying++;
          break;
      }

      if (d.duration_ms > 0) {
        totalDuration += d.duration_ms;
        completedCount++;
      }

      if (d.created_at) {
        const dateKey = d.created_at.toISOString().slice(0, 10);
        const day = dailyStats.get(dateKey) || { total: 0, successful: 0, failed: 0 };
        day.total++;
        if (d.status === DeliveryStatus.SUCCESS) day.successful++;
        if (d.status === DeliveryStatus.FAILED || d.status === DeliveryStatus.ABANDONED) day.failed++;
        dailyStats.set(dateKey, day);
      }
    }

    stats.success_rate = stats.total > 0 ? Math.round((stats.successful / stats.total) * 10000) / 100 : 0;
    stats.avg_duration_ms = completedCount > 0 ? Math.round(totalDuration / completedCount) : 0;
    stats.timeline = Array.from(dailyStats.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, data]) => ({ date, ...data }));

    return stats;
  }

  // ============================================================
  // Testing
  // ============================================================

  async testWebhook(organizationId: string, webhookId: string, testPayload?: any): Promise<{
    success: boolean;
    response_status?: number;
    response_body?: string;
    error?: string;
    duration_ms: number;
  }> {
    const webhook = await this.getWebhook(organizationId, webhookId);

    const payload = testPayload || {
      event: webhook.event,
      timestamp: new Date().toISOString(),
      organization_id: organizationId,
      data: { test: true, message: 'This is a test webhook delivery' },
    };

    const startTime = Date.now();

    try {
      const headers = this.buildHeaders(webhook, payload);
      const body = JSON.stringify(this.transformPayload(webhook, payload));

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), webhook.timeout_seconds * 1000);

      const response = await fetch(webhook.target_url, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const responseBody = await response.text();
      const durationMs = Date.now() - startTime;

      return {
        success: response.ok,
        response_status: response.status,
        response_body: responseBody,
        duration_ms: durationMs,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        duration_ms: Date.now() - startTime,
      };
    }
  }

  async replayDelivery(organizationId: string, deliveryId: string): Promise<WebhookDelivery> {
    const delivery = await this.deliveryRepo.findOne({
      where: { id: deliveryId, organization_id: organizationId },
      relations: ['webhook'],
    });
    if (!delivery) throw new NotFoundException('Delivery not found');

    const newDelivery = this.deliveryRepo.create({
      organization_id: organizationId,
      webhook_id: delivery.webhook_id,
      event: delivery.event,
      attempt: 1,
      status: DeliveryStatus.PENDING,
      payload: delivery.payload,
      request_headers: delivery.request_headers,
      request_body: delivery.request_body,
    });

    await this.deliveryRepo.save(newDelivery);
    this.queueDelivery(newDelivery.id);

    return newDelivery;
  }
}