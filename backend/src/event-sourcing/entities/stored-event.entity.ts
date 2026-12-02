import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { EventStoreStatus } from '../event-sourcing-enums';

/**
 * Immutable append-only event store. Every state-changing business operation is
 * recorded as an event. Events are never updated or deleted — only appended.
 * This provides a complete audit trail and enables temporal queries / time
 * travel reconstruction of any aggregate state at any point in time.
 */
@Entity('event_store_events')
@Index(['organization_id', 'stream_id'])
@Index(['organization_id', 'event_type'])
@Index(['organization_id', 'occurred_at'])
@Index(['stream_id', 'stream_version'], { unique: true })
@Index(['correlation_id'])
@Index(['causation_id'])
export class StoredEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'stream_id', length: 200 })
  stream_id: string;

  @Column({ name: 'stream_version', type: 'int' })
  stream_version: number;

  @Column({ name: 'event_type', length: 100 })
  event_type: string;

  @Column({ name: 'event_name', length: 200 })
  event_name: string;

  @Column({ type: 'jsonb', nullable: true })
  payload: Record<string, unknown>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown>;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  user_id: string;

  @Column({ name: 'correlation_id', length: 200, nullable: true })
  correlation_id: string;

  @Column({ name: 'causation_id', length: 200, nullable: true })
  causation_id: string;

  @Column({ name: 'occurred_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  occurred_at: Date;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}
