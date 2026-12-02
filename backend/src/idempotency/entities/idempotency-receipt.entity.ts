import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Lifecycle of an idempotency receipt. */
export const IDEMPOTENCY_STATUSES = [
  /** The receipt is claimed and the request is still executing. */
  'in_progress',
  /** The request finished successfully; the response can be replayed. */
  'completed',
  /** The request failed; the key may be retried with the same payload. */
  'failed',
] as const;
export type IdempotencyStatus = (typeof IDEMPOTENCY_STATUSES)[number];

/**
 * A durable receipt of one idempotent request.
 *
 * The row is the single source of truth for "has this exact request already
 * been executed?". It carries four things that together make retrying a
 * mutating API call safe:
 *
 * - `idempotency_key` — the caller's key, unique per tenant. A second request
 *   with the same key never creates a second side effect.
 * - `request_fingerprint` — a digest of the method, path, tenant, actor and
 *   body. Reusing a key with a *different* payload is a client bug and is
 *   rejected instead of silently replaying the wrong response.
 * - `lock_token` — ownership of the in-flight execution. A request that dies
 *   mid-flight leaves a stale lock that a later attempt may take over, so a
 *   crashed worker cannot block a key forever.
 * - `response_status` / `response_body` — the original response, replayed
 *   verbatim to every later retry.
 *
 * The tenant is part of the unique key on purpose: two tenants that happen
 * to pick the same idempotency key must not collide, and a replay must never
 * cross the tenant boundary.
 */
@Entity('idempotency_receipts')
@Index('UQ_idempotency_receipt_key', ['organization_id', 'idempotency_key'], {
  unique: true,
})
@Index('IDX_idempotency_receipt_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_idempotency_receipt_expires', ['expires_at'])
export class IdempotencyReceipt {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** The caller supplied `Idempotency-Key`. */
  @Column({ length: 255 })
  idempotency_key: string;

  /**
   * SHA-256 digest of the request identity.
   *
   * Computed over the method, the route, the tenant, the actor and a
   * canonicalised body, so that the same key used for a materially different
   * request is detected as a conflict.
   */
  @Column({ length: 64 })
  request_fingerprint: string;

  @Column({ length: 10 })
  method: string;

  @Column({ length: 500 })
  path: string;

  @Column({ type: 'varchar', length: 20, default: 'in_progress' })
  status: IdempotencyStatus;

  /** Ownership token of the in-flight execution; null once completed. */
  @Column({ length: 64, nullable: true })
  lock_token: string | null;

  /** When the current lock was taken, used to detect a stale execution. */
  @Column({ type: Date, nullable: true })
  locked_at: Date | null;

  /** HTTP status of the original response. */
  @Column({ type: 'int', nullable: true })
  response_status: number | null;

  /**
   * The original response body, serialised as JSON.
   *
   * The column is `text` rather than `jsonb` because the payload is opaque to
   * the platform: it is whatever the guarded handler returned, and replaying
   * it byte-for-byte must not depend on the database being able to re-parse
   * it. A sentinel marks a response that was too large to retain, in which
   * case the retry is rejected rather than answered with a truncated body.
   */
  @Column({ type: 'text', nullable: true })
  response_body: string | null;

  /** The response headers that are safe to replay (a fixed allow-list). */
  @Column({ type: 'simple-json', nullable: true })
  response_headers: Record<string, string> | null;

  /** The resource the original request created or mutated. */
  @Column({ length: 100, nullable: true })
  resource_type: string | null;

  @Column({ length: 100, nullable: true })
  resource_id: string | null;

  /** Failure detail of the last attempt, when the status is `failed`. */
  @Column({ length: 300, nullable: true })
  error_detail: string | null;

  /** How many times this key has been attempted, including the first one. */
  @Column({ type: 'int', default: 1 })
  attempt_count: number;

  /** How many times a completed response has been replayed. */
  @Column({ type: 'int', default: 0 })
  replay_count: number;

  /** When the receipt may be pruned; mirrors the configured retention. */
  @Column({ type: Date })
  expires_at: Date;

  @Column({ length: 100, nullable: true })
  actor_user_id: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
