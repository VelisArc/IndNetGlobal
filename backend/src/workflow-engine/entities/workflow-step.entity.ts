import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  JoinColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { WorkflowExecution } from './workflow-execution.entity';

/**
 * Runtime state of a single definition step inside one execution.
 *
 * The step *definition* itself lives in `workflow_definitions.steps`
 * (simple-json); this table is the execution ledger that records what
 * actually happened, who approved it and how often it was retried.
 */
export const WORKFLOW_STEP_RUN_STATUSES = [
  'pending',
  'running',
  'waiting_approval',
  'approved',
  'rejected',
  'completed',
  'failed',
  'skipped',
  'cancelled',
] as const;
export type WorkflowStepRunStatus = (typeof WORKFLOW_STEP_RUN_STATUSES)[number];

@Entity('workflow_steps')
@Check(
  'CHK_workflow_steps_status',
  "status IN ('pending','running','waiting_approval','approved','rejected','completed','failed','skipped','cancelled')",
)
@Index('IDX_workflow_steps_execution', ['execution_id', 'step_index'])
@Index('IDX_workflow_steps_org_status', ['organization_id', 'status'])
export class WorkflowStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  execution_id: string;

  /** Id of the step inside `workflow_definitions.steps`. */
  @Column({ length: 100, nullable: true })
  definition_step_id: string | null;

  @Column({ default: 0 })
  step_index: number;

  @Column({ length: 200 })
  step_name: string;

  @Column({ length: 40 })
  step_type: string;

  @Column({ type: 'varchar', length: 40, default: 'pending' })
  status: WorkflowStepRunStatus;

  @Column({ type: 'simple-json', nullable: true })
  config: Record<string, any> | null;

  @Column({ type: 'simple-json', default: '{}' })
  input: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  output: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  error_message: string | null;

  @Column({ default: 0 })
  retry_count: number;

  @Column({ default: 0 })
  max_retries: number;

  @Column({ nullable: true })
  started_at: Date | null;

  @Column({ nullable: true })
  completed_at: Date | null;

  @Column({ nullable: true })
  approved_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string | null;

  @Column({ type: 'text', nullable: true })
  approval_comment: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => WorkflowExecution, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'execution_id' })
  execution: WorkflowExecution;
}
