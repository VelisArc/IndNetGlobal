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

export enum ProcessType {
  DATA_ENTRY = 'data_entry',
  DOCUMENT_ROUTING = 'document_routing',
  APPROVAL_WORKFLOW = 'approval_workflow',
  RECONCILIATION = 'reconciliation',
  REPORT_GENERATION = 'report_generation',
  CUSTOMER_ONBOARDING = 'customer_onboarding',
  INVOICE_PROCESSING = 'invoice_processing',
  EMPLOYEE_OFFBOARDING = 'employee_offboarding',
}

export enum ProcessStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PAUSED = 'paused',
  ARCHIVED = 'archived',
}

export enum ExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum StepStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
}

@Entity('automation_processes')
@Index(['organization_id', 'status'])
@Index(['process_type'])
@Index(['created_at'])
export class AutomationProcess {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ProcessType })
  process_type: ProcessType;

  @Column({ type: 'enum', enum: ProcessStatus, default: ProcessStatus.DRAFT })
  status: ProcessStatus;

  @Column({ type: 'jsonb', default: {} })
  process_definition: any;

  @Column({ type: 'jsonb', default: [] })
  steps: any[];

  @Column({ type: 'jsonb', default: {} })
  trigger_config: any;

  @Column({ type: 'jsonb', default: {} })
  conditions: any;

  @Column({ type: 'jsonb', default: {} })
  ai_config: any;

  @Column({ type: 'jsonb', default: [] })
  integrations: any[];

  @Column({ type: 'integer', default: 0 })
  max_executions_per_day: number;

  @Column({ type: 'integer', default: 0 })
  timeout_seconds: number;

  @Column({ type: 'integer', default: 0 })
  retry_count: number;

  @Column({ type: 'boolean', default: false })
  require_human_approval: boolean;

  @Column({ type: 'boolean', default: true })
  is_enabled: boolean;

  @Column({ type: 'integer', default: 0 })
  total_executions: number;

  @Column({ type: 'integer', default: 0 })
  successful_executions: number;

  @Column({ type: 'integer', default: 0 })
  failed_executions: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  success_rate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_execution_time_ms: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_executed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('process_executions')
@Index(['organization_id', 'process_id'])
@Index(['execution_status'])
@Index(['started_at'])
export class ProcessExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  process_id: string;

  @Column({ type: 'uuid', nullable: true })
  triggered_by_id: string;

  @Column({ type: 'enum', enum: ExecutionStatus, default: ExecutionStatus.PENDING })
  execution_status: ExecutionStatus;

  @Column({ type: 'jsonb', default: {} })
  input_data: any;

  @Column({ type: 'jsonb', default: {} })
  output_data: any;

  @Column({ type: 'jsonb', default: [] })
  step_results: any[];

  @Column({ type: 'integer', default: 0 })
  total_steps: number;

  @Column({ type: 'integer', default: 0 })
  completed_steps: number;

  @Column({ type: 'integer', default: 0 })
  failed_steps: number;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
