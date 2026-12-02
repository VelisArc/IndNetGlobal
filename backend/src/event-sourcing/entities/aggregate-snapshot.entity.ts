import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { SnapshotStatus } from '../event-sourcing-enums';

/**
 * Periodic snapshots of aggregate state to avoid replaying the entire event
 * history for large streams. Snapshots are used as a starting point for
 * temporal reconstruction.
 */
@Entity('event_store_snapshots')
@Index(['organization_id', 'stream_id'])
@Index(['stream_id', 'stream_version'], { unique: true })
export class AggregateSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'stream_id', length: 200 })
  stream_id: string;

  @Column({ name: 'stream_version', type: 'int' })
  stream_version: number;

  @Column({ name: 'aggregate_type', length: 100 })
  aggregate_type: string;

  @Column({ name: 'aggregate_id', type: 'uuid' })
  aggregate_id: string;

  @Column({ type: 'jsonb', nullable: true })
  state: Record<string, unknown>;

  @Column({
    type: 'enum',
    enum: SnapshotStatus,
    default: SnapshotStatus.COMPLETED,
  })
  status: SnapshotStatus;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}
