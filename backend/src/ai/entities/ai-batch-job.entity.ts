import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
} from 'typeorm';

export enum BatchJobType {
  DOCUMENT_PROCESSING = 'document_processing',
  RFQ_ANALYSIS = 'rfq_analysis',
  SUPPLIER_ANALYSIS = 'supplier_analysis',
  RECOMMENDATION_GENERATION = 'recommendation_generation',
}

export enum BatchJobStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum BatchJobPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('ai_batch_jobs')
@Index(['organization_id', 'status'])
@Index(['created_at'])
export class AiBatchJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  created_by: string;

  @Column({ type: 'enum', enum: BatchJobType })
  job_type: BatchJobType;

  @Column({ type: 'enum', enum: BatchJobStatus, default: BatchJobStatus.PENDING })
  status: BatchJobStatus;

  @Column({ type: 'enum', enum: BatchJobPriority, default: BatchJobPriority.MEDIUM })
  priority: BatchJobPriority;

  @Column({ type: 'jsonb', nullable: true })
  input_ids: string[];

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  input_data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  errors: Array<{ item_id: string; error: string }>;

  @Column({ type: 'integer', default: 0 })
  total_items: number;

  @Column({ type: 'integer', default: 0 })
  processed_items: number;

  @Column({ type: 'integer', default: 0 })
  succeeded_items: number;

  @Column({ type: 'integer', default: 0 })
  failed_items: number;

  @Column({ type: 'integer', default: 0 })
  skipped_items: number;

  @Column({ type: 'timestamptz', nullable: true })
  started_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  completed_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelled_at: Date | null;

  @Column({ type: 'text', nullable: true })
  cancellation_reason: string | null;

  @Column({ type: 'real', nullable: true })
  progress: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date | null;
}