import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { lookup } from 'dns/promises';
import { isIP } from 'net';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { requireFields, requireString } from '../utils/validation.util';
import { WebhookDelivery } from './entities/webhook-delivery.entity';
import {
  WEBHOOK_EVENT_TOPICS,
  WebhookEndpoint,
} from './entities/webhook-endpoint.entity';
import {
  decryptWebhookSecret,
  encryptWebhookSecret,
  generateWebhookSecret,
  signWebhookPayload,
  validateWebhookUrl,
} from './webhook-security.util';

const VALID_TOPICS = new Set<string>(WEBHOOK_EVENT_TOPICS);

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    @InjectRepository(WebhookEndpoint)
    private readonly endpointRepo: Repository<WebhookEndpoint>,
    @InjectRepository(WebhookDelivery)
    private readonly deliveryRepo: Repository<WebhookDelivery>,
    private readonly auditService: AuditService,
  ) {}

  private sanitizeEvents(events: unknown): string[] {
    if (!Array.isArray(events) || events.length === 0) {
      return ['*'];
    }
    const cleaned = Array.from(
      new Set(
        events
          .map((e) => String(e || '').trim())
          .filter((e) => e.length > 0 && VALID_TOPICS.has(e)),
      ),
    );
    if (cleaned.length === 0) {
      throw new BadRequestException(
        'events must contain at least one valid webhook event topic',
      );
    }
    return cleaned.includes('*') ? ['*'] : cleaned;
  }

  private sanitizeCustomHeaders(headers: unknown): Record<string, string> {
    if (!headers || typeof headers !== 'object' || Array.isArray(headers)) {
      return {};
    }
    const forbidden = new Set([
      'host',
      'content-length',
      'content-type',
      'user-agent',
      'x-indnet-signature-256',
      'x-indnet-event',
      'x-indnet-delivery',
      'x-indnet-timestamp',
    ]);
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(headers as Record<string, unknown>)) {
      const key = String(k || '').trim();
      if (!key || forbidden.has(key.toLowerCase()) || !/^[A-Za-z0-9-]+$/.test(key)) {
        continue;
      }
      if (typeof v === 'string' && v.trim()) {
        out[key] = v.trim().slice(0, 500);
      }
      if (Object.keys(out).length >= 10) break;
    }
    return out;
  }

  async listEndpoints(orgId: string): Promise<WebhookEndpoint[]> {
    return this.endpointRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async createEndpoint(
    orgId: string,
    body: {
      name: string;
      url: string;
      description?: string;
      events?: string[];
      custom_headers?: Record<string, string>;
      is_active?: boolean;
    },
    actorId?: string,
  ): Promise<WebhookEndpoint & { signing_secret: string }> {
    requireFields(body, ['name', 'url']);
    const name = requireString(body.name, 'name', { min: 2, max: 120 });
    const url = validateWebhookUrl(body.url);
    const events = this.sanitizeEvents(body.events);
    const customHeaders = this.sanitizeCustomHeaders(body.custom_headers);
    const { secret, preview } = generateWebhookSecret();

    const entity = this.endpointRepo.create({
      organization_id: orgId,
      name,
      url,
      description: String(body.description || '').trim().slice(0, 300),
      signing_secret: encryptWebhookSecret(secret),
      secret_preview: preview,
      events,
      custom_headers: customHeaders,
      is_active: body.is_active !== false,
      created_by: actorId || null,
    });
    const saved = await this.endpointRepo.save(entity);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'webhook.endpoint_create',
      resource_type: 'webhook_endpoint',
      resource_id: saved.id,
      metadata: { name, url, events },
    });
    return { ...saved, signing_secret: secret };
  }

  async updateEndpoint(
    orgId: string,
    id: string,
    body: {
      name?: string;
      url?: string;
      description?: string;
      events?: string[];
      custom_headers?: Record<string, string>;
      is_active?: boolean;
    },
    actorId?: string,
  ): Promise<WebhookEndpoint> {
    const endpoint = await this.endpointRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!endpoint) throw new NotFoundException('Webhook endpoint not found');

    if (body.name !== undefined) {
      endpoint.name = requireString(body.name, 'name', { min: 2, max: 120 });
    }
    if (body.url !== undefined) {
      endpoint.url = validateWebhookUrl(body.url);
    }
    if (body.description !== undefined) {
      endpoint.description = String(body.description || '').trim().slice(0, 300);
    }
    if (body.events !== undefined) {
      endpoint.events = this.sanitizeEvents(body.events);
    }
    if (body.custom_headers !== undefined) {
      endpoint.custom_headers = this.sanitizeCustomHeaders(body.custom_headers);
    }
    if (body.is_active !== undefined) {
      endpoint.is_active = Boolean(body.is_active);
      if (endpoint.is_active) {
        endpoint.failure_count = 0;
      }
    }
    endpoint.version += 1;
    const saved = await this.endpointRepo.save(endpoint);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'webhook.endpoint_update',
      resource_type: 'webhook_endpoint',
      resource_id: saved.id,
      metadata: { is_active: saved.is_active, events: saved.events },
    });
    return saved;
  }

  async rotateSecret(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<{ id: string; secret_preview: string; signing_secret: string }> {
    const endpoint = await this.endpointRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!endpoint) throw new NotFoundException('Webhook endpoint not found');
    const { secret, preview } = generateWebhookSecret();
    endpoint.signing_secret = encryptWebhookSecret(secret);
    endpoint.secret_preview = preview;
    endpoint.version += 1;
    await this.endpointRepo.save(endpoint);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'webhook.secret_rotate',
      resource_type: 'webhook_endpoint',
      resource_id: endpoint.id,
    });
    return {
      id: endpoint.id,
      secret_preview: preview,
      signing_secret: secret,
    };
  }

  async deleteEndpoint(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<{ deleted: true }> {
    const endpoint = await this.endpointRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!endpoint) throw new NotFoundException('Webhook endpoint not found');
    await this.endpointRepo.remove(endpoint);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'webhook.endpoint_delete',
      resource_type: 'webhook_endpoint',
      resource_id: id,
      metadata: { name: endpoint.name },
    });
    return { deleted: true };
  }

  async getSummary(orgId: string): Promise<{
    total_endpoints: number;
    active_endpoints: number;
    delivered_24h: number;
    failed_24h: number;
    dead_letter_count: number;
    avg_latency_ms: number | null;
  }> {
    const endpoints = await this.endpointRepo.find({
      where: { organization_id: orgId },
    });
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const deliveries = await this.deliveryRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId })
      .orderBy('d.created_at', 'DESC')
      .take(500)
      .getMany();

    const recent = deliveries.filter(
      (d) => new Date(d.created_at).getTime() >= since.getTime(),
    );
    const delivered24h = recent.filter((d) => d.status === 'delivered').length;
    const failed24h = recent.filter(
      (d) => d.status === 'failed' || d.status === 'dead_letter',
    ).length;
    const deadLetterCount = deliveries.filter(
      (d) => d.status === 'dead_letter',
    ).length;
    const durations = recent
      .map((d) => d.duration_ms)
      .filter((v): v is number => typeof v === 'number' && v > 0);
    const avgLatency = durations.length
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : null;

    return {
      total_endpoints: endpoints.length,
      active_endpoints: endpoints.filter((e) => e.is_active).length,
      delivered_24h: delivered24h,
      failed_24h: failed24h,
      dead_letter_count: deadLetterCount,
      avg_latency_ms: avgLatency,
    };
  }

  async replayDeadLetters(
    orgId: string,
    actorId?: string,
  ): Promise<{ attempted: number; delivered: number; still_failing: number }> {
    const deadLetters = await this.deliveryRepo.find({
      where: { organization_id: orgId, status: 'dead_letter' },
      order: { created_at: 'DESC' },
      take: 25,
    });
    let delivered = 0;
    let stillFailing = 0;
    for (const item of deadLetters) {
      try {
        const res = await this.retryDelivery(orgId, item.id, actorId);
        if (res.status === 'delivered') delivered += 1;
        else stillFailing += 1;
      } catch {
        stillFailing += 1;
      }
    }
    return {
      attempted: deadLetters.length,
      delivered,
      still_failing: stillFailing,
    };
  }

  async listDeliveries(
    orgId: string,
    filters: { endpoint_id?: string; status?: string; limit?: number } = {},
  ): Promise<WebhookDelivery[]> {
    const qb = this.deliveryRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId });
    if (filters.endpoint_id) {
      qb.andWhere('d.endpoint_id = :endpointId', {
        endpointId: filters.endpoint_id,
      });
    }
    if (filters.status) {
      qb.andWhere('d.status = :status', { status: filters.status });
    }
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 40));
    return qb.orderBy('d.created_at', 'DESC').take(limit).getMany();
  }

  async sendTestPing(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<WebhookDelivery> {
    const endpoint = await this.endpointRepo
      .createQueryBuilder('ep')
      .addSelect('ep.signing_secret')
      .where('ep.id = :id AND ep.organization_id = :orgId', { id, orgId })
      .getOne();
    if (!endpoint) throw new NotFoundException('Webhook endpoint not found');

    const delivery = await this.deliverToEndpoint(
      endpoint,
      'webhook.test',
      {
        message: 'IndNetGlobal webhook connectivity test',
        endpoint_id: endpoint.id,
        endpoint_name: endpoint.name,
        triggered_by: actorId || null,
      },
    );
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'webhook.test_ping',
      resource_type: 'webhook_endpoint',
      resource_id: endpoint.id,
      metadata: { status: delivery.status, http_status: delivery.http_status },
    });
    return delivery;
  }

  async retryDelivery(
    orgId: string,
    deliveryId: string,
    actorId?: string,
  ): Promise<WebhookDelivery> {
    const existing = await this.deliveryRepo.findOne({
      where: { id: deliveryId, organization_id: orgId },
    });
    if (!existing) throw new NotFoundException('Webhook delivery not found');
    const endpoint = await this.endpointRepo
      .createQueryBuilder('ep')
      .addSelect('ep.signing_secret')
      .where('ep.id = :id AND ep.organization_id = :orgId', {
        id: existing.endpoint_id,
        orgId,
      })
      .getOne();
    if (!endpoint) throw new NotFoundException('Webhook endpoint not found');

    let parsedPayload: Record<string, any> = {};
    try {
      const envelope = JSON.parse(existing.payload);
      parsedPayload = envelope?.data ?? envelope;
    } catch {
      parsedPayload = {};
    }
    const delivery = await this.deliverToEndpoint(
      endpoint,
      existing.event_type,
      parsedPayload,
      existing,
    );
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'webhook.delivery_retry',
      resource_type: 'webhook_delivery',
      resource_id: delivery.id,
      metadata: { status: delivery.status, http_status: delivery.http_status },
    });
    return delivery;
  }

  /**
   * Non-blocking domain event emitter. Failures are logged and stored in the
   * delivery ledger, never throwing back into the caller's business transaction.
   */
  async dispatchEvent(
    orgId: string,
    eventType: string,
    data: Record<string, any>,
  ): Promise<void> {
    if (!orgId || !eventType) return;
    try {
      const endpoints = await this.endpointRepo
        .createQueryBuilder('ep')
        .addSelect('ep.signing_secret')
        .where('ep.organization_id = :orgId', { orgId })
        .andWhere('ep.is_active = :active', { active: true })
        .getMany();

      const subscribed = endpoints.filter(
        (ep) =>
          Array.isArray(ep.events) &&
          (ep.events.includes('*') || ep.events.includes(eventType)),
      );
      if (!subscribed.length) return;

      await Promise.allSettled(
        subscribed.map((ep) => this.deliverToEndpoint(ep, eventType, data)),
      );
    } catch (error: any) {
      this.logger.warn(
        `Webhook dispatch skipped for ${eventType} (${orgId}): ${error?.message || error}`,
      );
    }
  }

  private async ensureSafeResolvedTarget(urlStr: string): Promise<void> {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.replace(/^\[|\]$/g, '');
    if (isIP(host)) {
      validateWebhookUrl(urlStr);
      return;
    }
    try {
      const resolved = await lookup(host, { all: true });
      for (const entry of resolved) {
        const checkUrl =
          entry.family === 6
            ? `${parsed.protocol}//[${entry.address}]`
            : `${parsed.protocol}//${entry.address}`;
        validateWebhookUrl(checkUrl);
      }
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      // Let actual network fetch surface DNS lookup error if transient.
    }
  }

  private async deliverToEndpoint(
    endpoint: WebhookEndpoint,
    eventType: string,
    data: Record<string, any>,
    retryRow?: WebhookDelivery,
  ): Promise<WebhookDelivery> {
    const eventId = retryRow?.event_id || randomUUID();
    const timestampSeconds = Math.floor(Date.now() / 1000);
    const bodyObject = {
      id: eventId,
      event: eventType,
      organization_id: endpoint.organization_id,
      created_at: new Date(timestampSeconds * 1000).toISOString(),
      data,
    };
    const bodyString = JSON.stringify(bodyObject);

    const delivery =
      retryRow ||
      this.deliveryRepo.create({
        organization_id: endpoint.organization_id,
        endpoint_id: endpoint.id,
        event_type: eventType,
        event_id: eventId,
        payload: bodyString,
        status: 'pending',
        attempt_count: 0,
      });

    delivery.attempt_count = Number(delivery.attempt_count || 0) + 1;
    const started = Date.now();

    try {
      validateWebhookUrl(endpoint.url);
      await this.ensureSafeResolvedTarget(endpoint.url);
      const plaintextSecret = decryptWebhookSecret(endpoint.signing_secret || '');
      const signature = signWebhookPayload(
        bodyString,
        plaintextSecret,
        timestampSeconds,
      ).header;
      const response = await fetch(endpoint.url, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'IndNetGlobal-Webhooks/1.0',
          'X-IndNet-Event': eventType,
          'X-IndNet-Delivery': eventId,
          'X-IndNet-Timestamp': String(timestampSeconds),
          'X-IndNet-Signature-256': signature,
          ...(endpoint.custom_headers || {}),
        },
        body: bodyString,
      });
      const durationMs = Math.max(1, Date.now() - started);
      const text = await response.text().catch(() => '');
      delivery.http_status = response.status;
      delivery.duration_ms = durationMs;
      delivery.response_excerpt = text ? text.slice(0, 500) : null;

      if (response.status >= 200 && response.status < 300) {
        delivery.status = 'delivered';
        delivery.error_message = null;
        delivery.delivered_at = new Date();
        endpoint.failure_count = 0;
        endpoint.last_status_code = response.status;
        endpoint.last_delivered_at = delivery.delivered_at;
        endpoint.last_error = null;
      } else {
        delivery.status =
          delivery.attempt_count >= 5 ? 'dead_letter' : 'failed';
        delivery.error_message = `HTTP ${response.status}`;
        endpoint.failure_count = Number(endpoint.failure_count || 0) + 1;
        endpoint.last_status_code = response.status;
        endpoint.last_error = delivery.error_message;
      }
    } catch (error: any) {
      delivery.duration_ms = Math.max(1, Date.now() - started);
      delivery.status = delivery.attempt_count >= 5 ? 'dead_letter' : 'failed';
      delivery.error_message = String(error?.message || 'Delivery failed').slice(
        0,
        500,
      );
      endpoint.failure_count = Number(endpoint.failure_count || 0) + 1;
      endpoint.last_error = delivery.error_message;
    }

    await this.endpointRepo.save(endpoint).catch(() => undefined);
    return this.deliveryRepo.save(delivery);
  }
}
