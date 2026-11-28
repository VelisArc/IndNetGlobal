import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { IntegrationEntity } from './integration.entity';

export enum SyncJobStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  PARTIAL = 'partial',
}

export enum SyncDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
  BIDIRECTIONAL = 'bidirectional',
}

export enum SyncMode {
  FULL = 'full',
  INCREMENTAL = 'incremental',
  REALTIME = 'realtime',
}

@Entity('sync_jobs')
@Index(['integration_id', 'status'])
@Index(['status', 'created_at'])
@Index(['scheduled_at', 'status'])
export class SyncJobEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  integration_id: string;

  @Column({ type: 'uuid', nullable: true })
  triggered_by: string;

  @Column({
    type: 'enum',
    enum: SyncDirection,
    default: SyncDirection.BIDIRECTIONAL,
  })
  direction: SyncDirection;

  @Column({
    type: 'enum',
    enum: SyncMode,
    default: SyncMode.INCREMENTAL,
  })
  mode: SyncMode;

  @Column({ type: 'jsonb', default: {} })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  field_selection: Record<string, any>;

  @Column({
    type: 'enum',
    enum: SyncJobStatus,
    default: SyncJobStatus.PENDING,
  })
  status: SyncJobStatus;

  @Column({ type: 'int', default: 0 })
  records_processed: number;

  @Column({ type: 'int', default: 0 })
  records_created: number;

  @Column({ type: 'int', default: 0 })
  records_updated: number;

  @Column({ type: 'int', default: 0 })
  records_deleted: number;

  @Column({ type: 'int', default: 0 })
  records_failed: number;

  @Column({ type: 'jsonb', default: [] })
  errors: any[];

  @Column({ type: 'text', nullable: true })
  error_summary: string;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'int', default: 0 })
  duration_ms: number;

  @Column({ type: 'timestamp', nullable: true })
  scheduled_at: Date;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => IntegrationEntity, (integration) => integration.sync_jobs)
  @JoinColumn({ name: 'integration_id' })
  integration: IntegrationEntity;
}
