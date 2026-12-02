import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Workflow definition lifecycle.
 *
 *   draft ──publish──> active ──pause──> inactive ──resume──> active
 *     │                   │                   │
 *     └───────────────────┴───────────────────┴──> archived (terminal)
 *
 * `draft` is the only state in which the step list may be edited. `active`
 * definitions can be executed. `archived` is terminal.
 */
export const WORKFLOW_STATUSES = [
  'draft',
  'active',
  'inactive',
  'archived',
] as const;
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

/** Allowed status transitions. Anything else is rejected with a 409. */
export const WORKFLOW_STATUS_TRANSITIONS: Record<WorkflowStatus, WorkflowStatus[]> =
  {
    draft: ['active', 'inactive', 'archived'],
    active: ['inactive', 'archived'],
    inactive: ['active', 'archived'],
    archived: [],
  };

/**
 * Step kinds supported by the definition engine. The list is intentionally
 * small and explicit: every kind maps to a concrete executor in
 * `WorkflowDefinitionService`.
 */
export const WORKFLOW_STEP_TYPES = [
  'action',
  'approval',
  'condition',
  'delay',
  'webhook',
  'notification',
  'transform',
  'script',
] as const;
export type WorkflowStepType = (typeof WORKFLOW_STEP_TYPES)[number];

/** A single step of a workflow definition, stored inside `steps` (simple-json). */
export interface WorkflowDefinitionStep {
  id: string;
  name: string;
  type: WorkflowStepType;
  description?: string;
  config?: Record<string, any>;
  /** Step id to continue with when the step is approved. */
  next_on_approve?: string;
  /** Step id to continue with when the step is rejected. */
  next_on_reject?: string;
  /** Step id to continue with when a condition evaluates to true. */
  next_on_condition_true?: string;
  /** Step id to continue with when a condition evaluates to false. */
  next_on_condition_false?: string;
  /** Role allowed to decide an approval step. */
  assignee_role?: string;
  /** Explicit approver, when the step is assigned to one user. */
  assignee_user_id?: string | null;
  /** Minutes after which the step is considered overdue. */
  due_in_minutes?: number;
}

/**
 * Loosely typed step payload as it arrives from a client. The service
 * validates it and narrows it to a `WorkflowDefinitionStep`.
 */
export interface WorkflowDefinitionStepInput {
  id: string;
  name: string;
  type: string;
  description?: string;
  config?: Record<string, any>;
  next_on_approve?: string;
  next_on_reject?: string;
  next_on_condition_true?: string;
  next_on_condition_false?: string;
  assignee_role?: string;
  assignee_user_id?: string | null;
  due_in_minutes?: number;
}

@Entity('workflow_definitions')
@Check(
  'CHK_workflow_definitions_status',
  "status IN ('draft','active','inactive','archived')",
)
@Index('IDX_workflow_definitions_org_status', ['organization_id', 'status'])
@Index('IDX_workflow_definitions_org_created', ['organization_id', 'created_at'])
export class WorkflowDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 40, default: 'draft' })
  status: WorkflowStatus;

  /** Ordered step list of the definition. */
  @Column({ type: 'simple-json', default: '[]' })
  steps: WorkflowDefinitionStep[];

  /** Free-form configuration (defaults, notification settings, ...). */
  @Column({ type: 'simple-json', default: '{}' })
  config: Record<string, any>;

  /** Exactly one definition per organisation may be flagged as default. */
  @Column({ default: false })
  is_default: boolean;

  /** Incremented on every content change; used for optimistic locking. */
  @Column({ default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
