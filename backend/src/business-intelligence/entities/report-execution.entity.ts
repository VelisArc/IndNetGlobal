import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Report } from './report.entity';

export enum ReportExecutionStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum ReportExecutionTrigger {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  API = 'api',
  EVENT = 'event',
  BURST = 'burst',
}

@Entity('bi_report_executions')
@Index(['organizationId', 'reportId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'trigger'])
@Index(['organizationId', 'startedAt'])
export class ReportExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'execution_number', type: 'varchar', length: 50 })
  executionNumber: string;

  @Column({ name: 'report_id', type: 'uuid' })
  @Index()
  reportId: string;

  @ManyToOne(() => Report, { nullable: true })
  @JoinColumn({ name: 'report_id' })
  report: Report;

  @Column({
    type: 'enum',
    enum: ReportExecutionStatus,
    default: ReportExecutionStatus.PENDING,
  })
  status: ReportExecutionStatus;

  @Column({
    type: 'enum',
    enum: ReportExecutionTrigger,
    default: ReportExecutionTrigger.MANUAL,
  })
  trigger: ReportExecutionTrigger;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, any>;

  @Column({ name: 'queued_at', type: 'timestamp', nullable: true })
  queuedAt: Date;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ name: 'duration_seconds', type: 'int', nullable: true })
  durationSeconds: number;

  @Column({ name: 'row_count', type: 'int', default: 0 })
  rowCount: number;

  @Column({ name: 'output_size_bytes', type: 'bigint', default: 0 })
  outputSizeBytes: number;

  @Column({ name: 'output_format', type: 'varchar', length: 20, nullable: true })
  outputFormat: string;

  @Column({ name: 'output_url', type: 'varchar', length: 500, nullable: true })
  outputUrl: string;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'error_details', type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  delivery_results: Array<{
    recipient: string;
    method: string;
    status: 'sent' | 'failed' | 'pending';
    sent_at?: Date;
    error?: string;
  }>;

  @Column({ name: 'triggered_by_id', type: 'uuid', nullable: true })
  @Index()
  triggeredById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'triggered_by_id' })
  triggeredBy: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'organization_id', type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Computed properties
  get is_completed(): boolean {
    return this.status === ReportExecutionStatus.COMPLETED;
  }

  get is_failed(): boolean {
    return this.status === ReportExecutionStatus.FAILED;
  }

  get is_running(): boolean {
    return this.status === ReportExecutionStatus.RUNNING || this.status === ReportExecutionStatus.QUEUED;
  }
}
