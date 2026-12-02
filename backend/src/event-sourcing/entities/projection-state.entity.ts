import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ProjectionStatus } from '../event-sourcing-enums';

/**
 * Read-model projections built from the event stream. Each projection tracks
 * which event version it has processed up to, enabling incremental rebuilds
 * and replays.
 */
@Entity('event_store_projections')
@Index(['organization_id', 'status'])
@Index(['key'], { unique: true })
export class ProjectionState {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 100 })
  name: string;

  @Column({ name: 'aggregate_type', length: 100 })
  aggregate_type: string;

  @Column({ name: 'processed_up_to_version', type: 'int', default: 0 })
  processed_up_to_version: number;

  @Column({ name: 'event_count', type: 'int', default: 0 })
  event_count: number;

  @Column({
    type: 'enum',
    enum: ProjectionStatus,
    default: ProjectionStatus.IDLE,
  })
  status: ProjectionStatus;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  last_error: string;

  @Column({ name: 'rebuilt_at', type: 'timestamptz', nullable: true })
  rebuilt_at: Date;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
