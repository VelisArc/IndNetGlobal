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
import { WorkflowDefinition } from './workflow-definition.entity';

/**
 * Workflow execution lifecycle.
 *
 *   pending ──start──> running ──> completed
 *                          │  ├──> failed
 *                          │  ├──> cancelled
 *                          │  └──> waiting ──resume──> running
 *
 * `completed`, `failed` and `cancelled` are terminal.
 */
export const WORKFLOW_EXECUTION_STATUSES = [
  'pending',
  'running',
  'waiting',
  'completed',
  'failed',
  'cancelled',
] as const;
export type WorkflowExecutionStatus = (typeof WORKFLOW_EXECUTION_STATUSES)[number];

/** Allowed execution status transitions. */
export const WORKFLOW_EXECUTION_TRANSITIONS: Record<
  WorkflowExecutionStatus,
  WorkflowExecutionStatus[]
> = {
  pending: ['running', 'cancelled', 'failed'],
  running: ['waiting', 'completed', 'failed', 'cancelled'],
  waiting: ['running', 'cancelled', 'failed'],
  completed: [],
  failed: [],
  cancelled: [],
};

/** What caused the execution to start. */
export const WORKFLOW_EXECUTION_TRIGGERS = [
  'manual',
  'scheduled',
  'event',
  'webhook',
  'api',
  'retry',
] as const;
export type WorkflowExecutionTrigger = (typeof WORKFLOW_EXECUTION_TRIGGERS)[number];

/**
 * One row per execution of a workflow.
 *
 * The table is shared by the two engines of this module:
 *  - definition executions point at `definition_id` and walk the step list
 *    stored on the definition;
 *  - graph executions point at `workflow_id` and walk compiled nodes.
 *
 * Exactly one of `definition_id` / `workflow_id` is set.
 */
@Entity('workflow_executions')
@Check(
  'CHK_workflow_executions_status',
  "status IN ('pending','running','waiting','completed','failed','cancelled')",
)
@Index('IDX_workflow_executions_org_status', ['organization_id', 'status'])
@Index('IDX_workflow_executions_org_created', ['organization_id', 'created_at'])
@Index('IDX_workflow_executions_definition', ['definition_id', 'status'])
@Index('IDX_workflow_executions_workflow', ['workflow_id', 'status'])
export class WorkflowExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Definition engine: the workflow definition that is being executed. */
  @Column({ type: 'uuid', nullable: true })
  definition_id: string | null;

  /** Graph engine: the workflow graph that is being executed. */
  @Column({ type: 'uuid', nullable: true })
  workflow_id: string | null;

  /** Version of the graph workflow that produced this execution. */
  @Column({ length: 50, nullable: true })
  workflow_version: string | null;

  @Column({ type: 'varchar', length: 40, default: 'pending' })
  status: WorkflowExecutionStatus;

  @Column({ type: 'varchar', length: 40, default: 'manual' })
  trigger: WorkflowExecutionTrigger;

  /** Business object the execution was started for (purchase order, ...). */
  @Column({ length: 80, nullable: true })
  entity_type: string | null;

  @Column({ length: 100, nullable: true })
  entity_id: string | null;

  /** Caller supplied input payload. */
  @Column({ type: 'simple-json', default: '{}' })
  input: Record<string, any>;

  /** Result payload produced by the execution. */
  @Column({ type: 'simple-json', default: '{}' })
  output: Record<string, any>;

  /** Per-step results of a definition execution. */
  @Column({ type: 'simple-json', default: '[]' })
  step_results: WorkflowExecutionStepResult[];

  /** Mutable variable bag of a graph execution. */
  @Column({ type: 'simple-json', nullable: true })
  variables: Record<string, any> | null;

  /** Free-form execution context (correlation data, trigger payload). */
  @Column({ type: 'simple-json', nullable: true })
  context: Record<string, any> | null;

  @Column({ length: 255, nullable: true })
  correlation_id: string | null;

  @Column({ length: 100, nullable: true })
  triggered_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  initiated_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  parent_execution_id: string | null;

  @Column({ type: 'text', nullable: true })
  error_message: string | null;

  @Column({ type: 'simple-json', nullable: true })
  error_details: Record<string, any> | null;

  /** Index of the step the definition execution currently sits on. */
  @Column({ default: 0 })
  current_step_index: number;

  @Column({ default: 0 })
  step_count: number;

  @Column({ default: 0 })
  completed_step_count: number;

  @Column({ default: 0 })
  failed_step_count: number;

  @Column({ default: 0 })
  retry_count: number;

  @Column({ nullable: true })
  started_at: Date | null;

  @Column({ nullable: true })
  completed_at: Date | null;

  @Column({ nullable: true })
  duration_ms: number | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => WorkflowDefinition, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'definition_id' })
  definition: WorkflowDefinition | null;
}

/** One recorded step of a definition execution. */
export interface WorkflowExecutionStepResult {
  step_index: number;
  step_id: string;
  step_type: string;
  step_name: string;
  status: string;
  completed_at: string;
  result?: Record<string, any>;
}
