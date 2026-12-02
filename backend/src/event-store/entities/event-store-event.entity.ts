import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Append-only, immutable event store.
 *
 * Every state change in the platform is recorded as an immutable event in the
 * stream of its aggregate. Events are never updated or deleted — only appended.
 * This provides a complete, tamper-evident audit trail and enables event
 * sourcing, CQRS, temporal queries, and replay-based rebuilds of read models.
 */
@Entity('event_store_events')
@Index(['organization_id', 'aggregate_type', 'aggregate_id'])
@Index(['organization_id', 'event_type'])
@Index(['organization_id', 'created_at'])
@Index(['aggregate_id', 'version'])
export class EventStoreEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  /** The kind of aggregate this event belongs to (e.g. Order, Invoice, Quote). */
  @Column({ length: 100 })
  aggregate_type: string;

  /** The unique id of the aggregate instance. */
  @Column({ type: 'uuid' })
  aggregate_id: string;

  /** Monotonic version of the aggregate at the time this event was applied. */
  @Column({ type: 'int' })
  version: number;

  /** The domain event name (e.g. order.created, quote.accepted). */
  @Column({ length: 100 })
  event_type: string;

  /** Human-readable name of the event. */
  @Column({ length: 200 })
  event_name: string;

  /** Structured event payload. */
  @Column({ type: 'simple-json', default: '{}' })
  payload: Record<string, unknown>;

  /** Metadata: actor, causation id, correlation id, timestamp, ip, user agent. */
  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  /** Idempotency key so the same command cannot be applied twice. */
  @Column({ length: 255, nullable: true })
  idempotency_key: string;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
