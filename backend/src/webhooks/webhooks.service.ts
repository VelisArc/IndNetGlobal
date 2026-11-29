import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { lookup } from 'dns/promises';
import { isIP } from 'net';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { DomainEventsService } from '../events/domain-events.service';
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
  isBlockedIpAddress,
  signWebhookPayload,
  validateWebhookUrl,
} from './webhook-security.util';
import {
  isRetryableWebhookStatus,
  planWebhookRetry,
} from './webhook-retry.util';

const VALID_TOPICS = new Set<string>(WEBHOOK_EVENT_TOPICS);
const DELIVERY_LEASE_MS = 120_000;
const DELIVERY_BATCH_SIZE = 10;

@Injectable()
export class WebhooksService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WebhooksService.name);
  private retryTimer?: NodeJS.Timeout;
  private processingRetries = false;

  constructor(
    @InjectRepository(WebhookEndpoint)
    private readonly endpointRepo: Repository<WebhookEndpoint>,
    @InjectRepository(WebhookDelivery)
    private readonly deliveryRepo: Repository<WebhookDelivery>,
    private readonly auditService: AuditService,
    private readonly domainEvents: DomainEventsService,
  ) {}

  onModuleInit(): void {
    if (process.env.WEBHOOK_RETRY_ENABLED === 'false') return;
    const configured = Number(process.env.WEBHOOK_RETRY_INTERVAL_MS || 15_000);
    const intervalMs = Math.min(
      300_000,
      Math.max(5_000, Number.isFinite(configured) ? configured : 15_000),
    );
    this.retryTimer = setInterval(() => {
      void this.processDueDeliveries();
    }, intervalMs);
    this.retryTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.retryTimer) clearInterval(this.retryTimer);
  }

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
    if (body.is_active === true) {
      await this.deliveryRepo.update(
        {
          organization_id: orgId,
          endpoint_id: saved.id,
          status: 'failed',
          error_message: 'Endpoint is disabled',
        } as any,
        { status: 'pending', next_attempt_at: new Date(), error_message: null },
      );
      this.triggerDeliveryWorker();
    }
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
    pending_count: number;
    delivered_24h: number;
    failed_24h: number;
    dead_letter_count: number;
    avg_latency_ms: number | null;
  }> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [totalEndpoints, activeEndpoints, grouped, deadLetterCount, pendingCount] =
      await Promise.all([
        this.endpointRepo.count({ where: { organization_id: orgId } }),
        this.endpointRepo.count({
          where: { organization_id: orgId, is_active: true },
        }),
        this.deliveryRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId })
      .andWhere('d.created_at >= :since', { since })
      .select('d.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect('AVG(d.duration_ms)', 'avg_latency')
      .addSelect('COUNT(d.duration_ms)', 'latency_count')
      .groupBy('d.status')
      .getRawMany(),
        this.deliveryRepo.count({
          where: { organization_id: orgId, status: 'dead_letter' },
        }),
        this.deliveryRepo.count({
          where: { organization_id: orgId, status: 'pending' },
        }),
      ]);

    const counts = new Map<string, number>();
    let weightedLatency = 0;
    let latencyCount = 0;
    for (const row of grouped) {
      const count = Number(row.count || 0);
      counts.set(String(row.status), count);
      const rowLatencyCount = Number(row.latency_count || 0);
      const rowAverage = Number(row.avg_latency || 0);
      weightedLatency += rowAverage * rowLatencyCount;
      latencyCount += rowLatencyCount;
    }
    const avgLatency = latencyCount
      ? Math.round(weightedLatency / latencyCount)
      : null;
    const failed24h = (counts.get('failed') || 0) + (counts.get('dead_letter') || 0);

    return {
      total_endpoints: totalEndpoints,
      active_endpoints: activeEndpoints,
      pending_count: pendingCount,
      delivered_24h: counts.get('delivered') || 0,
      failed_24h: failed24h,
      dead_letter_count: deadLetterCount,
      avg_latency_ms: avgLatency,
    };
  }

  async replayDeadLetters(
    orgId: string,
    actorId?: string,
  ): Promise<{ attempted: number; queued: number; delivered: 0; still_failing: number }> {
    const deadLetters = await this.deliveryRepo.find({
      where: { organization_id: orgId, status: 'dead_letter' },
      order: { created_at: 'DESC' },
      take: 25,
    });
    let queued = 0;
    for (const item of deadLetters) {
      const result = await this.deliveryRepo.update(
        { id: item.id, organization_id: orgId, status: 'dead_letter' },
        {
          status: 'pending',
          attempt_count: 0,
          next_attempt_at: new Date(),
          http_status: null,
          duration_ms: null,
          response_excerpt: null,
          error_message: null,
          delivered_at: null,
        },
      );
      if (!result.affected) continue;
      queued += 1;
      await this.auditService
        .log({
          organization_id: orgId,
          actor_user_id: actorId,
          action: 'webhook.dead_letter_replay',
          resource_type: 'webhook_delivery',
          resource_id: item.id,
          metadata: { event_type: item.event_type },
        })
        .catch(() => undefined);
    }
    if (queued) this.triggerDeliveryWorker();
    return {
      attempted: deadLetters.length,
      queued,
      delivered: 0,
      still_failing: deadLetters.length - queued,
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
    if (existing.status === 'delivered') {
      throw new BadRequestException('A delivered webhook cannot be retried');
    }
    if (existing.status === 'pending') {
      throw new BadRequestException('This webhook delivery is already queued');
    }

    if (existing.status !== 'failed' && existing.status !== 'dead_letter') {
      throw new BadRequestException('Only failed deliveries can be retried');
    }
    // Compare-and-set prevents two operators and the worker from sending the
    // same row concurrently. The lease recovers it if this process stops.
    const leaseUntil = new Date(Date.now() + DELIVERY_LEASE_MS);
    const claimed = await this.deliveryRepo.update(
      {
        id: existing.id,
        organization_id: orgId,
        status: existing.status,
      },
      {
        status: 'pending',
        attempt_count: 0,
        next_attempt_at: leaseUntil,
        http_status: null,
        duration_ms: null,
        response_excerpt: null,
        error_message: null,
        delivered_at: null,
      },
    );
    if (!claimed.affected) {
      throw new ConflictException('This webhook delivery was claimed by another retry');
    }
    existing.status = 'pending';
    existing.attempt_count = 0;
    existing.next_attempt_at = leaseUntil;
    existing.http_status = null;
    existing.duration_ms = null;
    existing.response_excerpt = null;
    existing.error_message = null;
    existing.delivered_at = null;
    const endpoint = await this.endpointRepo
      .createQueryBuilder('ep')
      .addSelect('ep.signing_secret')
      .where('ep.id = :id AND ep.organization_id = :orgId', {
        id: existing.endpoint_id,
        orgId,
      })
      .getOne();
    if (!endpoint) {
      existing.status = 'failed';
      existing.next_attempt_at = null;
      await this.deliveryRepo.save(existing);
      throw new NotFoundException('Webhook endpoint not found');
    }
    if (!endpoint.is_active) {
      existing.status = 'failed';
      existing.next_attempt_at = new Date(Date.now() + 300_000);
      existing.error_message = 'Endpoint is disabled';
      await this.deliveryRepo.save(existing);
      throw new BadRequestException('Enable the webhook endpoint before retrying');
    }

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
    // Mirror the event onto the in-process bus first. Internal consumers (the
    // automation engine) must observe webhook-topic events they do not
    // subscribe to over HTTP; failures are isolated inside the bus.
    void this.domainEvents
      ?.emit({ organization_id: orgId, event_type: eventType, data })
      .catch(() => undefined);
    try {
      const endpoints = await this.endpointRepo
        .createQueryBuilder('ep')
        .where('ep.organization_id = :orgId', { orgId })
        .andWhere('ep.is_active = :active', { active: true })
        .getMany();

      const subscribed = endpoints.filter(
        (ep) =>
          Array.isArray(ep.events) &&
          (ep.events.includes('*') || ep.events.includes(eventType)),
      );
      if (!subscribed.length) return;

      const now = new Date();
      const deliveries = subscribed.map((endpoint) => {
        const eventId = randomUUID();
        return this.deliveryRepo.create({
          organization_id: endpoint.organization_id,
          endpoint_id: endpoint.id,
          event_type: eventType,
          event_id: eventId,
          payload: JSON.stringify({
            id: eventId,
            event: eventType,
            organization_id: endpoint.organization_id,
            created_at: now.toISOString(),
            data,
          }),
          status: 'pending',
          attempt_count: 0,
          next_attempt_at: now,
        });
      });
      // Persist the delivery intent before returning to the domain service.
      // Network I/O runs from the background worker, so a slow receiver cannot
      // hold up purchase, receiving, payment, or quality operations.
      await this.deliveryRepo.save(deliveries);
      this.triggerDeliveryWorker();
    } catch (error: any) {
      this.logger.warn(
        `Webhook dispatch skipped for ${eventType} (${orgId}): ${error?.message || error}`,
      );
    }
  }

  private async processDueDeliveries(): Promise<void> {
    if (this.processingRetries) return;
    this.processingRetries = true;
    try {
      const claimed = await this.claimDueDeliveries();
      await Promise.allSettled(
        claimed.map(async (delivery) => {
          const endpoint = await this.endpointRepo
            .createQueryBuilder('ep')
            .addSelect('ep.signing_secret')
            .where(
              'ep.id = :id AND ep.organization_id = :orgId',
              { id: delivery.endpoint_id, orgId: delivery.organization_id },
            )
            .getOne();
          if (!endpoint) {
            delivery.status = 'dead_letter';
            delivery.error_message = 'Webhook endpoint no longer exists';
            delivery.next_attempt_at = null;
            await this.deliveryRepo.save(delivery);
            return;
          }
          if (!endpoint.is_active) {
            delivery.status = 'failed';
            delivery.error_message = 'Endpoint is disabled';
            delivery.next_attempt_at = new Date(Date.now() + 300_000);
            await this.deliveryRepo.save(delivery);
            return;
          }
          await this.deliverToEndpoint(
            endpoint,
            delivery.event_type,
            {},
            delivery,
          );
        }),
      );
    } catch (error: any) {
      this.logger.warn(
        `Webhook retry worker pass failed: ${String(error?.message || error).slice(0, 300)}`,
      );
    } finally {
      this.processingRetries = false;
    }
  }

  private triggerDeliveryWorker(): void {
    if (process.env.WEBHOOK_RETRY_ENABLED === 'false') return;
    void this.processDueDeliveries();
  }

  private async claimDueDeliveries(): Promise<WebhookDelivery[]> {
    const now = new Date();
    const leaseUntil = new Date(now.getTime() + DELIVERY_LEASE_MS);
    const isPostgres = this.deliveryRepo.manager.connection.options.type === 'postgres';

    const claim = async (repo: Repository<WebhookDelivery>) => {
      const query = repo
        .createQueryBuilder('d')
        .where(
          `((d.status = 'pending' AND (d.next_attempt_at IS NULL OR d.next_attempt_at <= :now))
          OR (d.status = 'failed' AND d.next_attempt_at IS NOT NULL AND d.next_attempt_at <= :now))`,
          { now },
        )
        .orderBy('d.created_at', 'ASC')
        .take(DELIVERY_BATCH_SIZE);
      if (isPostgres) {
        query.setLock('pessimistic_write').setOnLocked('skip_locked');
      }
      const due = await query.getMany();
      for (const delivery of due) {
        delivery.status = 'pending';
        delivery.next_attempt_at = leaseUntil;
      }
      return due.length ? repo.save(due) : due;
    };

    if (isPostgres) {
      return this.deliveryRepo.manager.transaction((manager) =>
        claim(manager.getRepository(WebhookDelivery)),
      );
    }
    return claim(this.deliveryRepo);
  }

  private async resolveSafeTarget(
    urlStr: string,
  ): Promise<Array<{ address: string; family: 4 | 6 }>> {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.replace(/^\[|\]$/g, '');
    const ipVersion = isIP(host);
    let resolved: Array<{ address: string; family: 4 | 6 }>;
    if (ipVersion === 4 || ipVersion === 6) {
      resolved = [{ address: host, family: ipVersion }];
    } else {
      let timer: NodeJS.Timeout | undefined;
      try {
        const addresses = await Promise.race([
          lookup(host, { all: true, verbatim: true }),
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error('Webhook DNS lookup timed out')),
              5000,
            );
            timer.unref?.();
          }),
        ]);
        resolved = addresses
          .filter((entry) => entry.family === 4 || entry.family === 6)
          .map((entry) => ({
            address: entry.address,
            family: entry.family as 4 | 6,
          }));
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    if (
      !resolved.length ||
      resolved.some((entry) => isBlockedIpAddress(entry.address))
    ) {
      throw new BadRequestException(
        'Webhook host resolves to a private or reserved IP address',
      );
    }
    return resolved;
  }

  private postToPinnedTarget(
    urlStr: string,
    addresses: Array<{ address: string; family: 4 | 6 }>,
    headers: Record<string, string>,
    body: string,
  ): Promise<{ status: number; excerpt: string | null; retryAfter: string | null }> {
    const parsed = new URL(urlStr);
    const target = addresses[0];
    const transport = parsed.protocol === 'https:' ? httpsRequest : httpRequest;

    return new Promise((resolve, reject) => {
      let settled = false;
      let request: ReturnType<typeof httpsRequest>;
      let timeout: NodeJS.Timeout;
      const finishWithError = (error: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        reject(error);
      };

      timeout = setTimeout(
        () => request.destroy(new Error('Webhook request timed out')),
        8000,
      );
      timeout.unref?.();

      request = transport(
        {
          hostname: parsed.hostname.replace(/^\[|\]$/g, ''),
          port: parsed.port ? Number(parsed.port) : undefined,
          path: `${parsed.pathname}${parsed.search}`,
          method: 'POST',
          headers,
          // Resolve once, validate every answer, then pin the socket to an
          // approved address. TLS still verifies the original hostname.
          lookup: ((_hostname: string, options: any, callback: any) => {
            if (options?.all) callback(null, [target]);
            else callback(null, target.address, target.family);
          }) as any,
        },
        (response) => {
          const chunks: Buffer[] = [];
          let storedBytes = 0;
          response.on('data', (value: Buffer | string) => {
            if (storedBytes >= 500) return;
            const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
            const excerpt = chunk.subarray(0, 500 - storedBytes);
            chunks.push(excerpt);
            storedBytes += excerpt.length;
          });
          response.on('error', finishWithError);
          response.on('aborted', () =>
            finishWithError(
              new Error('Webhook response ended before completion'),
            ),
          );
          response.on('end', () => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            const excerpt = Buffer.concat(chunks).toString('utf8');
            const retryAfterHeader = response.headers['retry-after'];
            resolve({
              status: response.statusCode || 0,
              excerpt: excerpt || null,
              retryAfter: Array.isArray(retryAfterHeader)
                ? retryAfterHeader[0] || null
                : retryAfterHeader || null,
            });
          });
        },
      );
      request.on('error', finishWithError);
      request.end(body);
    });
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
    const bodyString = retryRow?.payload || JSON.stringify(bodyObject);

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
        next_attempt_at: null,
      });

    delivery.attempt_count = Number(delivery.attempt_count || 0) + 1;
    const started = Date.now();

    try {
      validateWebhookUrl(endpoint.url);
      const safeAddresses = await this.resolveSafeTarget(endpoint.url);
      const plaintextSecret = decryptWebhookSecret(endpoint.signing_secret || '');
      const signature = signWebhookPayload(
        bodyString,
        plaintextSecret,
        timestampSeconds,
      ).header;
      const response = await this.postToPinnedTarget(
        endpoint.url,
        safeAddresses,
        {
          'Content-Type': 'application/json',
          'User-Agent': 'IndNetGlobal-Webhooks/1.0',
          'X-IndNet-Event': eventType,
          'X-IndNet-Delivery': eventId,
          'X-IndNet-Timestamp': String(timestampSeconds),
          'X-IndNet-Signature-256': signature,
          ...(endpoint.custom_headers || {}),
        },
        bodyString,
      );
      const durationMs = Math.max(1, Date.now() - started);
      delivery.http_status = response.status;
      delivery.duration_ms = durationMs;
      delivery.response_excerpt = response.excerpt;

      if (response.status >= 200 && response.status < 300) {
        delivery.status = 'delivered';
        delivery.next_attempt_at = null;
        delivery.error_message = null;
        delivery.delivered_at = new Date();
        endpoint.failure_count = 0;
        endpoint.last_status_code = response.status;
        endpoint.last_delivered_at = delivery.delivered_at;
        endpoint.last_error = null;
      } else {
        const retryable = isRetryableWebhookStatus(response.status);
        const retryPlan = planWebhookRetry(
          delivery.attempt_count,
          retryable,
          response.retryAfter,
        );
        delivery.status = retryPlan.retry ? 'failed' : 'dead_letter';
        delivery.next_attempt_at = retryPlan.nextAttemptAt;
        delivery.error_message = `HTTP ${response.status}`;
        endpoint.failure_count = Number(endpoint.failure_count || 0) + 1;
        endpoint.last_status_code = response.status;
        endpoint.last_error = delivery.error_message;
      }
    } catch (error: any) {
      delivery.duration_ms = Math.max(1, Date.now() - started);
      const retryable = !(error instanceof BadRequestException);
      const retryPlan = planWebhookRetry(delivery.attempt_count, retryable);
      delivery.status = retryPlan.retry ? 'failed' : 'dead_letter';
      delivery.next_attempt_at = retryPlan.nextAttemptAt;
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
