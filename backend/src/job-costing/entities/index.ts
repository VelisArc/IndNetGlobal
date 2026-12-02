import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type CostType = 'material' | 'labour' | 'overhead' | 'subcontract' | 'expense';
export type JobStatus = 'planned' | 'in_progress' | 'on_hold' | 'completed' | 'cancelled';

/** A job / project with its budget, revenue target and lifecycle status. */
@Entity('job_costing_jobs')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class CostJob {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ name: 'customer_name', length: 200, nullable: true })
  customerName?: string | null;

  @Column({ name: 'customer', length: 200, nullable: true })
  customer?: string | null;

  @Column({ name: 'budget_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  budgetAmount!: number;

  @Column({ name: 'budget_at_completion', type: 'decimal', precision: 18, scale: 2, default: 0 })
  budgetAtCompletion!: number;

  @Column({ name: 'revenue_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  revenueAmount!: number;

  @Column({ name: 'contract_value', type: 'decimal', precision: 18, scale: 2, default: 0 })
  contractValue!: number;

  @Column({ name: 'percent_complete', type: 'decimal', precision: 5, scale: 2, default: 0 })
  percentComplete!: number;

  @Column({ name: 'overhead_rate_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  overheadRatePct!: number;

  @Column({ type: 'varchar', length: 20, default: 'planned' })
  status!: JobStatus;

  @Column({ name: 'start_date', type: Date, nullable: true })
  startDate?: string | null;

  @Column({ name: 'due_date', type: Date, nullable: true })
  dueDate?: string | null;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A single cost posting against a job, categorised for roll-up. */
@Entity('job_costing_entries')
@Index(['organizationId'])
@Index(['organizationId', 'jobId'])
@Index(['organizationId', 'type'])
export class CostEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'job_id', type: 'uuid' })
  jobId!: string;

  @Column({ type: 'varchar', length: 20, default: 'material' })
  type!: CostType;

  @Column({ name: 'cost_type', type: 'varchar', length: 20, default: 'material' })
  cost_type!: CostType;

  @Column({ length: 7, default: '' })
  period!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount!: number;

  @Column({ name: 'entry_date', type: Date, nullable: true })
  entryDate?: string | null;

  @Column({ length: 200, nullable: true })
  reference?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only lifecycle events for jobs and cost postings. */
@Entity('job_costing_events')
@Index(['organizationId'])
@Index(['organizationId', 'jobId'])
export class CostJobEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'job_id', type: 'uuid', nullable: true })
  jobId?: string | null;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** A billing or earned-value milestone on a costed job. */
@Entity('job_costing_milestones')
@Index(['organizationId'])
@Index(['organizationId', 'jobId'])
export class CostJobMilestone {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'job_id', type: 'uuid' })
  jobId!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ name: 'planned_value', type: 'decimal', precision: 18, scale: 2, default: 0 })
  plannedValue!: number;

  @Column({ name: 'planned_pct', type: 'decimal', precision: 5, scale: 2, default: 0 })
  plannedPct!: number;

  @Column({ name: 'planned_pct_order', type: 'decimal', precision: 5, scale: 2, default: 0 })
  planned_pct!: number;

  @Column({ default: false })
  achieved!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

export { CostEntry as CostJobEntry };
