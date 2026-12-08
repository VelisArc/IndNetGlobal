import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import { WebhookEndpoint } from '../entities/webhook-endpoint.entity';
import { WebhookDelivery } from '../entities/webhook-delivery.entity';
import { Connector } from '../entities/connector.entity';

interface WebhookEvent {
  eventId: string;
  eventType: string;
  tenantId: string;
  connectorId?: string;
  payload: any;
  headers?: Record<string, string>;
  timestamp: Date;
}

interface DeliveryResult {
  success: boolean;
  statusCode?: number;
  responseBody?: string;
  error?: string;
  latencyMs: number;
}

@Injectable()
export class WebhookManagerService {
  private readonly logger = new Logger(WebhookManagerService.name);
  private readonly signatureCache: Map<string, string> = new Map();

  constructor(
    @InjectRepository(WebhookEndpoint)
    private readonly endpointRepo: Repository<WebhookEndpoint>,
    @InjectRepository(WebhookDelivery)
    private readonly deliveryRepo: Repository<WebhookDelivery>,
    @InjectRepository(Connector)
    private readonly connectorRepo: Repository<Connector>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('webhook-delivery')
    private readonly webhookQueue: Queue,
  ) {}

  async registerEndpoint(endpoint: Partial<WebhookEndpoint>): Promise<WebhookEndpoint> {
    const secret = endpoint.secret || crypto.randomBytes(32).toString('hex');
    const entity = this.endpointRepo.create({
      ...endpoint,
      endpointId: crypto.randomUUID(),
      secret,
      isActive: true,
    });

    const saved = await this.endpointRepo.save(entity);

    await this.eventEmitter.emitAsync('webhook.endpoint.registered', {
      endpointId: saved.endpointId,
      tenantId: saved.tenantId,
      timestamp: new Date(),
    });

    return saved;
  }

  async updateEndpoint(endpointId: string, updates: Partial<WebhookEndpoint>): Promise<WebhookEndpoint> {
    const endpoint = await this.endpointRepo.findOne({ where: { endpointId } });
    if (!endpoint) throw new Error(`Endpoint ${endpointId} not found`);

    Object.assign(endpoint, updates);
    return this.endpointRepo.save(endpoint);
  }

  async deleteEndpoint(endpointId: string): Promise<void> {
    await this.endpointRepo.delete(endpointId);
  }

  async getEndpoint(endpointId: string): Promise<WebhookEndpoint | null> {
    return this.endpointRepo.findOne({ where: { endpointId } });
  }

  async getEndpoints(tenantId: string, filters: { connectorId?: string; isActive?: boolean } = {}): Promise<WebhookEndpoint[]> {
    const query = this.endpointRepo.createQueryBuilder('e')
      .where('e.tenantId = :tenantId', { tenantId });

    if (filters.connectorId) query.andWhere('e.connectorId = :connectorId', { connectorId: filters.connectorId });
    if (filters.isActive !== undefined) query.andWhere('e.isActive = :isActive', { isActive: filters.isActive });

    return query.orderBy('e.createdAt', 'DESC').getMany();
  }

  async handleIncomingEvent(event: WebhookEvent): Promise<void> {
    const endpoints = await this.getMatchingEndpoints(event);

    for (const endpoint of endpoints) {
      await this.queueDelivery(endpoint, event);
    }

    await this.eventEmitter.emitAsync('webhook.event.received', {
      eventId: event.eventId,
      eventType: event.eventType,
      tenantId: event.tenantId,
      matchedEndpoints: endpoints.length,
      timestamp: new Date(),
    });
  }

  private async getMatchingEndpoints(event: WebhookEvent): Promise<WebhookEndpoint[]> {
    const query = this.endpointRepo.createQueryBuilder('e')
      .where('e.tenantId = :tenantId', { tenantId: event.tenantId })
      .andWhere('e.isActive = true');

    if (event.connectorId) {
      query.andWhere('(e.connectorId = :connectorId OR e.connectorId IS NULL)', { connectorId: event.connectorId });
    }

    if (event.eventType) {
      query.andWhere('(e.events IS NULL OR e.events @> :events)', { events: JSON.stringify([event.eventType]) });
    }

    return query.getMany();
  }

  private async queueDelivery(endpoint: WebhookEndpoint, event: WebhookEvent): Promise<void> {
    const delivery = this.deliveryRepo.create({
      deliveryId: crypto.randomUUID(),
      endpointId: endpoint.endpointId,
      eventId: event.eventId,
      eventType: event.eventType,
      payload: event.payload,
      status: 'pending',
      attempt: 1,
    });

    await this.deliveryRepo.save(delivery);

    await this.webhookQueue.add('deliver-webhook', {
      deliveryId: delivery.deliveryId,
      endpointId: endpoint.endpointId,
      eventId: event.eventId,
      eventType: event.eventType,
      payload: event.payload,
      url: endpoint.url,
      headers: endpoint.headers,
      secret: endpoint.secret,
      timeout: endpoint.timeoutMs,
      retryLimit: endpoint.retryLimit,
    });
  }

  async deliverWebhook(jobData: any): Promise<DeliveryResult> {
    const { deliveryId, endpointId, eventId, eventType, payload, url, headers, secret, timeout, retryLimit } = jobData;
    const startTime = Date.now();

    const delivery = await this.deliveryRepo.findOne({ where: { deliveryId } });
    if (!delivery) throw new Error(`Delivery ${deliveryId} not found`);

    const endpoint = await this.endpointRepo.findOne({ where: { endpointId } });
    if (!endpoint) throw new Error(`Endpoint ${endpointId} not found`);

    try {
      const signature = this.generateSignature(payload, secret);
      const requestHeaders = {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': signature,
        'X-Webhook-Event': eventType,
        'X-Webhook-ID': eventId,
        'X-Webhook-Timestamp': new Date().toISOString(),
        ...headers,
      };

      const response = await this.sendWebhook(url, payload, requestHeaders, timeout);

      const result: DeliveryResult = {
        success: response.ok,
        statusCode: response.status,
        responseBody: response.body,
        latencyMs: Date.now() - startTime,
      };

      if (result.success) {
        delivery.status = 'delivered';
        delivery.deliveredAt = new Date();
        delivery.responseStatus = response.status;
        delivery.responseBody = response.body;
        delivery.metadata = {
          ...(delivery.metadata || {}),
          latencyMs: result.latencyMs,
          deliveredVia: 'webhook_manager',
        };
        endpoint.deliveryCount++;
        endpoint.lastDeliveryAt = new Date();
        endpoint.lastSuccessAt = new Date();
      } else {
        delivery.status = 'failed';
        delivery.errorMessage = `HTTP ${response.status}: ${response.body}`;
        delivery.responseStatus = response.status;
        delivery.responseBody = response.body;
        delivery.metadata = {
          ...(delivery.metadata || {}),
          latencyMs: result.latencyMs,
        };
        endpoint.failureCount++;
        endpoint.lastDeliveryAt = new Date();
        endpoint.lastFailureAt = new Date();
        endpoint.lastError = delivery.errorMessage;

        if (delivery.attempt < retryLimit) {
          delivery.status = 'retrying';
          delivery.attempt++;
          delivery.nextRetryAt = new Date(Date.now() + Math.pow(2, delivery.attempt) * 1000);
        }
      }

      await this.deliveryRepo.save(delivery);
      await this.endpointRepo.save(endpoint);

      await this.eventEmitter.emitAsync('webhook.delivery.completed', {
        deliveryId,
        endpointId,
        eventId,
        success: result.success,
        statusCode: result.statusCode,
        latencyMs: result.latencyMs,
        timestamp: new Date(),
      });

      return result;
    } catch (error) {
      const result: DeliveryResult = {
        success: false,
        error: error.message,
        latencyMs: Date.now() - startTime,
      };

      delivery.status = 'failed';
      delivery.errorMessage = error.message;
      delivery.attempt++;
      delivery.metadata = {
        ...(delivery.metadata || {}),
        latencyMs: Date.now() - startTime,
        failureStage: 'delivery',
      };

      if (delivery.attempt < retryLimit) {
        delivery.status = 'retrying';
        delivery.nextRetryAt = new Date(Date.now() + Math.pow(2, delivery.attempt) * 1000);
      }

      await this.deliveryRepo.save(delivery);

      endpoint.failureCount++;
      endpoint.lastDeliveryAt = new Date();
      endpoint.lastFailureAt = new Date();
      endpoint.lastError = error.message;
      await this.endpointRepo.save(endpoint);

      return result;
    }
  }

  private async sendWebhook(url: string, payload: any, headers: Record<string, string>, timeout: number): Promise<any> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const body = await response.text();
      return { ok: response.ok, status: response.status, body };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private generateSignature(payload: any, secret: string): string {
    const cacheKey = `${secret}:${JSON.stringify(payload)}`;
    const cached = this.signatureCache.get(cacheKey);
    if (cached) return cached;

    const hmac = crypto.createHmac('sha256', secret);
    hmac.update(JSON.stringify(payload));
    const signature = hmac.digest('hex');

    if (this.signatureCache.size > 10000) {
      const firstKey = this.signatureCache.keys().next().value;
      this.signatureCache.delete(firstKey);
    }
    this.signatureCache.set(cacheKey, signature);

    return signature;
  }

  async verifySignature(payload: any, signature: string, secret: string): Promise<boolean> {
    const expected = this.generateSignature(payload, secret);
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  }

  async getDeliveryHistory(endpointId: string, limit: number = 100): Promise<WebhookDelivery[]> {
    return this.deliveryRepo.find({
      where: { endpointId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async getDeliveryStats(tenantId: string, timeRange?: { start: Date; end: Date }): Promise<any> {
    const endpoints = await this.getEndpoints(tenantId);
    const endpointIds = endpoints.map(e => e.endpointId);

    if (endpointIds.length === 0) {
      return { total: 0, delivered: 0, failed: 0, pending: 0, successRate: 0 };
    }

    const where: any = { endpointId: In(endpointIds) };
    if (timeRange) where.createdAt = Between(timeRange.start, timeRange.end);

    const deliveries = await this.deliveryRepo.find({ where });

    return {
      total: deliveries.length,
      delivered: deliveries.filter(d => d.status === 'delivered').length,
      failed: deliveries.filter(d => d.status === 'failed').length,
      pending: deliveries.filter(d => d.status === 'pending').length,
      retrying: deliveries.filter(d => d.status === 'retrying').length,
      successRate: deliveries.length > 0 ? deliveries.filter(d => d.status === 'delivered').length / deliveries.length : 0,
      averageLatency: deliveries.length > 0 ? deliveries.reduce((sum, d) => sum + (d.metadata?.latencyMs || 0), 0) / deliveries.length : 0,
    };
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async processRetryQueue(): Promise<void> {
    const now = new Date();
    const retries = await this.deliveryRepo.find({
      where: { status: 'retrying', nextRetryAt: Between(new Date(0), now) },
      take: 50,
    });

    for (const delivery of retries) {
      const endpoint = await this.endpointRepo.findOne({ where: { endpointId: delivery.endpointId } });
      if (endpoint) {
        await this.webhookQueue.add('deliver-webhook', {
          deliveryId: delivery.deliveryId,
          endpointId: endpoint.endpointId,
          eventId: delivery.eventId,
          eventType: delivery.eventType,
          payload: delivery.payload,
          url: endpoint.url,
          headers: endpoint.headers,
          secret: endpoint.secret,
          timeout: endpoint.timeoutMs,
          retryLimit: endpoint.retryLimit,
        });
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldDeliveries(): Promise<void> {
    const cutoff = new Date(Date.now() - 30 * 86400000);
    await this.deliveryRepo.delete({ createdAt: LessThan(cutoff) });
  }
}

import { LessThan } from 'typeorm';