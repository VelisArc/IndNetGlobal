import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ReplayStatus, ReplayDirection } from '../event-sourcing-enums';

/**
 * Replay jobs used to rebuild read models or re-derive state from historical
 * events, either forward or backward to a specific point in time.
 */
@Entity('event_store_replays')
@Index(['organization_id', 'status'])
@Index(['status', 'created_at'])
export class ReplayJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'stream_id', length: 200, nullable: true })
  stream_id: string;

  @Column({ name: 'aggregate_type', length: 100, nullable: true })
  aggregate_type: string;

  @Column({ name: 'from_version', type: 'int' })
  from_version: number;

  @Column({ name: 'to_version', type: 'int' })
  to_version: number;

  @Column({
    type: 'enum',
    enum: ReplayDirection,
    default: ReplayDirection.FORWARD,
  })
  direction: ReplayDirection;

  @Column({
    type: 'enum',
    enum: ReplayStatus,
    default: ReplayStatus.PENDING,
  })
  status: ReplayStatus;

  @Column({ name: 'events_processed', type: 'int', default: 0 })
  events_processed: number;

  @Column({ name: 'events_failed', type: 'int', default: 0 })
  events_failed: number;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  started_at: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completed_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  error: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
