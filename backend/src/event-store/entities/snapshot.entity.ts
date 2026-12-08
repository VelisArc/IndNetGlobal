import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Aggregate snapshots taken at points in time to allow fast rebuilds of
 * read models without replaying the entire event stream.
 */
@Entity('event_store_snapshots')
@Index(['organization_id', 'aggregate_type', 'aggregate_id'])
@Index(['organization_id', 'created_at'])
export class EventStoreSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 100 })
  aggregate_type: string;

  @Column({ type: 'uuid' })
  aggregate_id: string;

  /** Version of the aggregate this snapshot represents. */
  @Column({ type: 'int' })
  version: number;

  /** Serialized aggregate state. */
  @Column({ type: 'simple-json', default: '{}' })
  state: Record<string, unknown>;

  /** Number of events replayed to reach this snapshot. */
  @Column({ type: 'int', default: 0 })
  event_count: number;

  /** Soft-active flag so stale snapshots can be superseded without deletion. */
  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
