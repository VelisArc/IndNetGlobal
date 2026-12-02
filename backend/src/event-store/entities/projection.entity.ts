import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Read-model projections built from the event stream. Tracks which projection
 * has processed up to which event position so projections can resume after
 * restarts and be rebuilt from scratch.
 */
@Entity('event_store_projections')
@Index(['organization_id', 'name'], { unique: true })
@Index(['organization_id', 'status'])
export class EventStoreProjection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 100 })
  name: string;

  /** The aggregate types this projection listens to. */
  @Column({ type: 'simple-json', default: '[]' })
  aggregate_types: string[];

  /** The last processed event id (position in the stream). */
  @Column({ type: 'uuid', nullable: true })
  last_event_id: string;

  /** Last processed event sequence number. */
  @Column({ type: 'int', default: 0 })
  last_event_version: number;

  @Column({ length: 50, default: 'active' })
  status: string; // active, paused, failed, rebuilding

  @Column({ type: 'simple-json', default: '{}' })
  stats: Record<string, unknown>;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
