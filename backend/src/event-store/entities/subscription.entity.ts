import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Durable subscriptions to the event stream. Consumers (e.g. integration
 * adapters, notification services, read-model builders) register a subscription
 * and track their position so they can resume after failures without losing
 * events.
 */
@Entity('event_store_subscriptions')
@Index(['organization_id', 'name'], { unique: true })
@Index(['organization_id', 'status'])
export class EventStoreSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 100 })
  name: string;

  /** Human description of what this subscription does. */
  @Column({ type: 'text', nullable: true })
  description: string;

  /** Event types this subscription cares about (empty = all). */
  @Column({ type: 'simple-json', default: '[]' })
  event_types: string[];

  /** Aggregate types this subscription cares about (empty = all). */
  @Column({ type: 'simple-json', default: '[]' })
  aggregate_types: string[];

  /** HTTP endpoint or consumer group that receives the events. */
  @Column({ length: 500 })
  endpoint: string;

  @Column({ length: 50, default: 'active' })
  status: string; // active, paused, failed, circuit_broken

  /** Position this subscription has processed up to. */
  @Column({ type: 'uuid', nullable: true })
  last_event_id: string;

  @Column({ type: 'int', default: 0 })
  last_event_version: number;

  @Column({ type: 'simple-json', default: '{}' })
  stats: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  config: Record<string, unknown>;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
