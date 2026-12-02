import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { AuditService } from '../audit/audit.service';
import {
  IdempotencyReceipt,
  IdempotencyStatus,
} from './entities/idempotency-receipt.entity';

/** The header a client uses to make a mutating request retry-safe. */
export const IDEMPOTENCY_HEADER = 'idempotency-key';

/** Secondary header accepted for clients that cannot set the primary one. */
export const IDEMPOTENCY_HEADER_FALLBACK = 'x-idempotency-key';

/** Minimum accepted key length; anything shorter is guessable. */
const MIN_KEY_LENGTH = 8;

/** Maximum accepted key length, matching the storage column. */
const MAX_KEY_LENGTH = 255;

/** Default retention of a receipt before it may be pruned. */
const DEFAULT_TTL_SECONDS = 24 * 60 * 60;

/**
 * How long an in-flight execution may hold its lock before another attempt
 * is allowed to take it over. A worker that dies mid-request must not block
 * the key forever, but a legitimate slow request must not be stolen either,
 * so the window is generous and configurable.
 */
const DEFAULT_LOCK_TIMEOUT_SECONDS = 120;

/** Response bodies larger than this are not retained for replay. */
const MAX_RETAINED_RESPONSE_BYTES = 256 * 1024;

/** Sentinel stored when a response was too large to retain. */
const RESPONSE_TOO_LARGE = '__indnet_response_too_large__';

/** Response headers that may be replayed to the client. */
const REPLAYABLE_HEADERS = [
  'location',
  'etag',
  'content-type',
  'x-resource-id',
  'x-request-id',
];

/** The outcome of trying to claim a key. */
export type IdempotencyClaim =
  | {
      /** The caller owns the execution and must run the handler. */
      outcome: 'execute';
      receipt: IdempotencyReceipt;
    }
  | {
      /** A completed response exists and is being replayed. */
      outcome: 'replay';
      receipt: IdempotencyReceipt;
      status: number;
      body: unknown;
      headers: Record<string, string>;
    }
  | {
      /** Another attempt currently owns the key. */
      outcome: 'in_flight';
      receipt: IdempotencyReceipt;
    };

export interface IdempotencyClaimInput {
  organization_id: string;
  idempotency_key: string;
  method: string;
  path: string;
  /** The raw request body; it is canonicalised before hashing. */
  body?: unknown;
  actor_user_id?: string | null;
  resource_type?: string | null;
  resource_id?: string | null;
  ttl_seconds?: number;
  lock_timeout_seconds?: number;
}

export interface IdempotencySummary {
  total: number;
  by_status: Record<IdempotencyStatus, number>;
  replayed_total: number;
  attempts_total: number;
  expiring_soon: number;
  expired: number;
}

@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(
    @InjectRepository(IdempotencyReceipt)
    private readonly receiptRepo: Repository<IdempotencyReceipt>,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Key handling
  // ============================================================

  /**
   * Extracts the idempotency key from the request headers.
   *
   * The header name is matched case-insensitively because Node lower-cases
   * incoming header names, but a client may send the canonical spelling and
   * some proxies preserve the original casing.
   */
  static extractKey(headers: Record<string, any> | undefined): string | null {
    if (!headers) return null;
    const raw =
      headers[IDEMPOTENCY_HEADER] ??
      headers[IDEMPOTENCY_HEADER_FALLBACK] ??
      headers[IDEMPOTENCY_HEADER.toUpperCase()] ??
      headers[IDEMPOTENCY_HEADER_FALLBACK.toUpperCase()];
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    return trimmed ? trimmed : null;
  }

  /**
   * Validates a caller supplied key.
   *
   * The key is stored verbatim, so it must be printable and bounded. A key
   * that is too short is rejected rather than accepted, because short keys
   * collide by accident and a collision would replay the wrong response.
   */
  static validateKey(key: string): string {
    if (typeof key !== 'string') {
      throw new BadRequestException('The Idempotency-Key header must be a string');
    }
    const trimmed = key.trim();
    if (trimmed.length < MIN_KEY_LENGTH) {
      throw new BadRequestException(
        `The Idempotency-Key header must be at least ${MIN_KEY_LENGTH} characters`,
      );
    }
    if (trimmed.length > MAX_KEY_LENGTH) {
      throw new BadRequestException(
        `The Idempotency-Key header must be at most ${MAX_KEY_LENGTH} characters`,
      );
    }
    if (!/^[\x21-\x7E]+$/.test(trimmed)) {
      throw new BadRequestException(
        'The Idempotency-Key header may only contain printable ASCII characters',
      );
    }
    return trimmed;
  }

  // ============================================================
  // Fingerprinting
  // ============================================================

  /**
   * The digest that identifies "the same request".
   *
   * Two requests are the same when they target the same route, carry the
   * same body, and are made by the same actor in the same tenant. Object
   * keys are sorted before hashing so that a client that serialises its
   * JSON in a different order still hits the receipt.
   */
  static fingerprint(input: {
    organization_id: string;
    method: string;
    path: string;
    body?: unknown;
    actor_user_id?: string | null;
  }): string {
    const canonical = IdempotencyService.canonicalise(input.body);
    const payload = [
      input.organization_id,
      input.method.toUpperCase(),
      input.path,
      input.actor_user_id ?? '',
      canonical,
    ].join('|');

    return crypto.createHash('sha256').update(payload).digest('hex');
  }

  /**
   * Produces a stable JSON representation of hashing.
   *
   * `JSON.stringify` preserves insertion order, so two structurally equal
   * bodies with different key order would otherwise hash differently. The
   * canonical form sorts object keys recursively and preserves array order,
   * because an array is ordered data.
   */
  private static canonicalise(value: unknown): string {
    if (value === undefined) return 'null';
    if (value === null) return 'null';

    if (typeof value === 'number') {
      return Number.isFinite(value) ? String(value) : 'null';
    }
    if (typeof value === 'boolean' || typeof value === 'string') {
      return JSON.stringify(value);
    }

    if (Array.isArray(value)) {
      return `[${value.map((item) => IdempotencyService.canonicalise(item)).join(',')}]`;
    }

    if (typeof value === 'object') {
      const source = value as Record<string, unknown>;
      const keys = Object.keys(source)
        .filter((key) => source[key] !== undefined)
        .sort();
      const parts = keys.map(
        (key) =>
          `${JSON.stringify(key)}:${IdempotencyService.canonicalise(source[key])}`,
      );
      return `{${parts.join(',')}}`;
    }

    // Functions and symbols cannot appear in a JSON body; treat them as absent.
    return 'null';
  }

  // ============================================================
  // Claim / complete / fail
  // ============================================================

  /**
   * Claims an idempotency key for execution.
   *
   * The three outcomes are:
   *
   * - `execute` — this attempt owns the key and must run the handler.
   * - `replay` — a completed response exists and is returned to the caller
   *   without touching the business logic again.
   * - `in_flight` — another attempt owns the key right now. The caller gets
   *   a 409 rather than a duplicate execution.
   *
   * A key that was used with a *different* payload is a conflict, not a
   * replay: silently returning the first response would hide a client bug
   * that would otherwise have created a second, different resource.
   */
  async claim(input: IdempotencyClaimInput): Promise<IdempotencyClaim> {
    const organizationId = input.organization_id;
    if (!organizationId) {
      throw new BadRequestException(
        'An organization context is required to use an idempotency key',
      );
    }

    const key = IdempotencyService.validateKey(input.idempotency_key);
    const method = String(input.method || 'POST').toUpperCase();
    const path = String(input.path || '/').slice(0, 500);
    const fingerprint = IdempotencyService.fingerprint({
      organization_id: organizationId,
      method,
      path,
      body: input.body,
      actor_user_id: input.actor_user_id ?? null,
    });

    const ttlSeconds = Math.min(
      Math.max(Number(input.ttl_seconds ?? DEFAULT_TTL_SECONDS), 60),
      30 * 24 * 60 * 60,
    );
    const lockTimeoutSeconds = Math.min(
      Math.max(
        Number(input.lock_timeout_seconds ?? DEFAULT_LOCK_TIMEOUT_SECONDS),
        10,
      ),
      60 * 60,
    );

    const existing = await this.receiptRepo.findOne({
      where: { organization_id: organizationId, idempotency_key: key },
    });

    if (existing) {
      return this.claimExisting(existing, {
        fingerprint,
        method,
        path,
        actor_user_id: input.actor_user_id ?? null,
        resource_type: input.resource_type ?? null,
        resource_id: input.resource_id ?? null,
        ttl_seconds: ttlSeconds,
        lock_timeout_seconds: lockTimeoutSeconds,
      });
    }

    const lockToken = crypto.randomUUID();
    const now = new Date();

    const receipt = this.receiptRepo.create({
      organization_id: organizationId,
      idempotency_key: key,
      request_fingerprint: fingerprint,
      method,
      path,
      status: 'in_progress',
      lock_token: lockToken,
      locked_at: now,
      attempt_count: 1,
      replay_count: 0,
      expires_at: new Date(now.getTime() + ttlSeconds * 1000),
      actor_user_id: input.actor_user_id ?? null,
      resource_type: input.resource_type ?? null,
      resource_id: input.resource_id ?? null,
    });

    try {
      const saved = await this.receiptRepo.save(receipt);
      return { outcome: 'execute', receipt: saved };
    } catch (error: any) {
      // A concurrent request won the unique index race. Re-read and let the
      // caller replay or wait, rather than failing the request outright.
      const raced = await this.receiptRepo.findOne({
        where: { organization_id: organizationId, idempotency_key: key },
      });
      if (!raced) throw error;

      this.logger.debug(
        `Idempotency key ${key} was claimed concurrently for ${organizationId}`,
      );

      return this.claimExisting(raced, {
        fingerprint,
        method,
        path,
        actor_user_id: input.actor_user_id ?? null,
        resource_type: input.resource_type ?? null,
        resource_id: input.resource_id ?? null,
        ttl_seconds: ttlSeconds,
        lock_timeout_seconds: lockTimeoutSeconds,
      });
    }
  }

  /**
   * Decides what to do with an existing receipt.
   */
  private async claimExisting(
    existing: IdempotencyReceipt,
    context: {
      fingerprint: string;
      method: string;
      path: string;
      actor_user_id: string | null;
      resource_type: string | null;
      resource_id: string | null;
      ttl_seconds: number;
      lock_timeout_seconds: number;
    },
  ): Promise<IdempotencyClaim> {
    if (existing.request_fingerprint !== context.fingerprint) {
      throw new ConflictException(
        'This Idempotency-Key was already used for a different request',
      );
    }

    if (existing.status === 'completed') {
      return {
        outcome: 'replay',
        receipt: existing,
        status: existing.response_status ?? 200,
        body: IdempotencyService.decodeBody(existing.response_body),
        headers: existing.response_headers ?? {},
      };
    }

    if (existing.status === 'failed') {
      // A failed attempt may be retried with the same key: the retry is the
      // whole point of a stable key.
      return this.takeOver(existing, context);
    }

    // `in_progress`: take the lock over only when the previous holder died.
    const lockTimeoutMs = context.lock_timeout_seconds * 1000;
    const lockedAt = existing.locked_at ? new Date(existing.locked_at).getTime() : 0;
    const stale = !lockedAt || Date.now() - lockedAt > lockTimeoutMs;

    if (stale) {
      this.logger.warn(
        `Taking over stale idempotency lock ${existing.idempotency_key} for organization ${existing.organization_id}`,
      );
      return this.takeOver(existing, context);
    }

    return { outcome: 'in_flight', receipt: existing };
  }

  /**
   * Re-claims a receipt for a fresh attempt.
   */
  private async takeOver(
    existing: IdempotencyReceipt,
    context: {
      fingerprint: string;
      method: string;
      path: string;
      actor_user_id: string | null;
      resource_type: string | null;
      resource_id: string | null;
      ttl_seconds: number;
      lock_timeout_seconds: number;
    },
  ): Promise<IdempotencyClaim> {
    const lockToken = crypto.randomUUID();
    const now = new Date();

    existing.status = 'in_progress';
    existing.lock_token = lockToken;
    existing.locked_at = now;
    existing.attempt_count = Number(existing.attempt_count || 0) + 1;
    existing.error_detail = null;
    existing.response_status = null;
    existing.response_body = null;
    existing.response_headers = null;
    existing.expires_at = new Date(now.getTime() + context.ttl_seconds * 1000);
    if (context.actor_user_id) existing.actor_user_id = context.actor_user_id;

    const saved = await this.receiptRepo.save(existing);
    return { outcome: 'execute', receipt: saved };
  }

  /**
   * Records the successful outcome of an execution.
   *
   * The response is stored so that later retries receive exactly what the
   * first caller received, including the status code.
   */
  async complete(
    receipt: IdempotencyReceipt,
    response: {
      status: number;
      body: unknown;
      headers?: Record<string, any>;
      resource_type?: string | null;
      resource_id?: string | null;
    },
  ): Promise<IdempotencyReceipt> {
    const encoded = IdempotencyService.encodeBody(response.body);

    receipt.status = 'completed';
    receipt.lock_token = null;
    receipt.locked_at = null;
    receipt.response_status = response.status;
    receipt.response_body = encoded;
    receipt.response_headers = IdempotencyService.pickHeaders(response.headers);
    if (response.resource_type) receipt.resource_type = response.resource_type;
    if (response.resource_id) receipt.resource_id = response.resource_id;
    receipt.error_detail = null;

    const saved = await this.receiptRepo.save(receipt);
    return saved;
  }

  /**
   * Records a failed attempt.
   *
   * The receipt is kept so the audit trail survives the failure, but its
   * status allows a retry with the same key.
   */
  async fail(
    receipt: IdempotencyReceipt,
    error: unknown,
  ): Promise<IdempotencyReceipt> {
    receipt.status = 'failed';
    receipt.lock_token = null;
    receipt.locked_at = null;
    receipt.error_detail = IdempotencyService.describeError(error).slice(0, 300);

    const saved = await this.receiptRepo.save(receipt);
    return saved;
  }

  /**
   * Marks a replayed receipt, for the replay counter.
   */
  async markReplayed(receipt: IdempotencyReceipt): Promise<void> {
    receipt.replay_count = Number(receipt.replay_count || 0) + 1;
    await this.receiptRepo.save(receipt);
  }

  // ============================================================
  // Read side
  // ============================================================

  /**
   * Lists the receipts of a tenant.
   */
  async list(
    organizationId: string,
    filters: {
      status?: IdempotencyStatus;
      idempotency_key?: string;
      method?: string;
      q?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{
    items: IdempotencyReceipt[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = Math.max(1, Number(filters.page ?? 1) || 1);
    const limit = Math.min(Math.max(1, Number(filters.limit ?? 50) || 50), 200);

    const query = this.receiptRepo
      .createQueryBuilder('receipt')
      .where('receipt.organization_id = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('receipt.status = :status', { status: filters.status });
    }
    if (filters.idempotency_key) {
      query.andWhere('receipt.idempotency_key = :key', {
        key: filters.idempotency_key,
      });
    }
    if (filters.method) {
      query.andWhere('receipt.method = :method', {
        method: filters.method.toUpperCase(),
      });
    }
    if (filters.q && filters.q.trim()) {
      const term = `%${filters.q.trim()}%`;
      query.andWhere(
        '(receipt.idempotency_key ILIKE :term OR receipt.path ILIKE :term OR receipt.resource_id ILIKE :term)',
        { term },
      );
    }

    const [items, total] = await query
      .orderBy('receipt.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  /**
   * Reads one receipt of a tenant.
   */
  async get(
    organizationId: string,
    id: string,
  ): Promise<IdempotencyReceipt> {
    const receipt = await this.receiptRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!receipt) throw new NotFoundException('Idempotency receipt not found');
    return receipt;
  }

  /**
   * Aggregated statistics of the tenant's idempotency traffic.
   */
  async summary(organizationId: string): Promise<IdempotencySummary> {
    const receipts = await this.receiptRepo.find({
      where: { organization_id: organizationId },
      take: 10000,
    });

    const by_status: Record<IdempotencyStatus, number> = {
      in_progress: 0,
      completed: 0,
      failed: 0,
    };

    let replayed_total = 0;
    let attempts_total = 0;
    const now = Date.now();
    let expiring_soon = 0;
    let expired = 0;

    for (const receipt of receipts) {
      if (receipt.status in by_status) {
        by_status[receipt.status] += 1;
      }
      replayed_total += Number(receipt.replay_count || 0);
      attempts_total += Number(receipt.attempt_count || 0);

      const remaining = new Date(receipt.expires_at).getTime() - now;
      if (remaining <= 0) expired += 1;
      else if (remaining <= 24 * 60 * 60 * 1000) expiring_soon += 1;
    }

    return {
      total: receipts.length,
      by_status,
      replayed_total,
      attempts_total,
      expiring_soon,
      expired,
    };
  }

  /**
   * Removes one receipt of a tenant.
   *
   * Deleting a completed receipt means the key may be used again, so the
   * action is only available to an administrator.
   */
  async remove(organizationId: string, id: string): Promise<void> {
    const receipt = await this.get(organizationId, id);
    await this.receiptRepo.remove(receipt);
  }

  /**
   * Removes receipts whose retention has elapsed.
   *
   * Pruning is bounded so a large backlog cannot lock the table for long.
   */
  async prune(batchSize = 500): Promise<{ deleted: number }> {
    const expired = await this.receiptRepo.find({
      where: { expires_at: new Date() },
      take: batchSize,
    });
    if (!expired.length) return { deleted: 0 };

    await this.receiptRepo.remove(expired);
    return { deleted: expired.length };
  }

  /**
   * Writes the audit trail for a replayed or rejected request.
   */
  async auditReplay(
    organizationId: string,
    receipt: IdempotencyReceipt,
    actorUserId: string | null,
  ): Promise<void> {
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorUserId ?? undefined,
      action: 'idempotency.replayed',
      resource_type: 'idempotency_receipt',
      resource_id: receipt.id,
      metadata: {
        idempotency_key: receipt.idempotency_key,
        method: receipt.method,
        path: receipt.path,
        attempt_count: receipt.attempt_count,
      },
    });
  }

  // ============================================================
  // Internals
  // ============================================================

  /**
   * Serialises a response body for replay.
   *
   * A body that cannot be serialised, or one that is too large to retain, is
   * replaced by a sentinel. The sentinel makes the retry fail loudly instead
   * of returning a silently truncated response.
   */
  private static encodeBody(body: unknown): string | null {
    if (body === undefined || body === null) return null;

    let serialised: string;
    try {
      serialised = JSON.stringify(body);
    } catch {
      return RESPONSE_TOO_LARGE;
    }
    if (serialised === undefined) return null;

    if (Buffer.byteLength(serialised, 'utf8') > MAX_RETAINED_RESPONSE_BYTES) {
      return RESPONSE_TOO_LARGE;
    }
    return serialised;
  }

  /**
   * Restores a stored response body.
   */
  private static decodeBody(stored: string | null): unknown {
    if (stored === null || stored === undefined) return null;
    if (stored === RESPONSE_TOO_LARGE) {
      throw new ConflictException(
        'The original response of this Idempotency-Key was too large to store and cannot be replayed',
      );
    }
    try {
      return JSON.parse(stored);
    } catch {
      return null;
    }
  }

  /**
   * Keeps only the response headers that are safe and useful to replay.
   */
  private static pickHeaders(
    headers: Record<string, any> | undefined,
  ): Record<string, string> {
    if (!headers) return {};
    const picked: Record<string, string> = {};
    for (const name of REPLAYABLE_HEADERS) {
      const value = headers[name] ?? headers[name.toLowerCase()];
      if (typeof value === 'string' && value) picked[name] = value;
    }
    return picked;
  }

  /**
   * A short, safe description of a failure.
   */
  private static describeError(error: unknown): string {
    if (!error) return 'Unknown error';
    if (typeof error === 'string') return error;
    const candidate = error as { message?: string; name?: string; status?: number };
    const status = candidate.status ? ` (${candidate.status})` : '';
    const message = candidate.message || candidate.name || 'Unknown error';
    return `${message}${status}`;
  }
}
