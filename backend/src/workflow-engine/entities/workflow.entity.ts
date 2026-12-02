import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { WorkflowExecution } from './workflow-execution.entity';

/**
 * Lifecycle of a graph workflow.
 *
 *   draft ──publish──> active ──deprecate──> deprecated
 *     │                   │                       │
 *     └───────────────────┴───────────────────────┴──> archived (terminal)
 */
export const WORKFLOW_LIFECYCLE_STATUSES = [
  'draft',
  'active',
  'paused',
  'deprecated',
  'archived',
] as const;
export type WorkflowLifecycleStatus = (typeof WORKFLOW_LIFECYCLE_STATUSES)[number];

/** Allowed lifecycle transitions; invalid transitions are rejected with 409. */
export const WORKFLOW_LIFECYCLE_TRANSITIONS: Record<
  WorkflowLifecycleStatus,
  WorkflowLifecycleStatus[]
> = {
  draft: ['active', 'archived'],
  active: ['paused', 'deprecated', 'archived'],
  paused: ['active', 'archived'],
  deprecated: ['archived'],
  archived: [],
};

/** What starts a graph workflow. */
export const WORKFLOW_TRIGGER_TYPES = [
  'manual',
  'scheduled',
  'event',
  'webhook',
  'api',
  'condition',
] as const;
export type WorkflowTriggerType = (typeof WORKFLOW_TRIGGER_TYPES)[number];

/** Node kinds understood by the graph executor. */
export const NODE_TYPES = [
  'start',
  'end',
  'task',
  'condition',
  'parallel',
  'merge',
  'delay',
  'human_task',
  'script',
  'api_call',
  'webhook',
  'sub_workflow',
  'loop',
  'switch',
  'error_handler',
] as const;
export type NodeType = (typeof NODE_TYPES)[number];

/** Lifecycle of a human task. */
export const TASK_STATUSES = [
  'pending',
  'assigned',
  'in_progress',
  'completed',
  'rejected',
  'escalated',
  'expired',
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** Lifecycle of a single node inside an execution. */
export const NODE_EXECUTION_STATUSES = [
  'pending',
  'running',
  'waiting',
  'completed',
  'failed',
  'skipped',
] as const;
export type NodeExecutionStatus = (typeof NODE_EXECUTION_STATUSES)[number];

/**
 * A workflow graph: a set of nodes connected by edges. The graph is edited
 * while the workflow is a draft and compiled (topologically sorted) when it
 * is published.
 */
@Entity('workflows')
@Check(
  'CHK_workflows_status',
  "status IN ('draft','active','paused','deprecated','archived')",
)
@Index('IDX_workflows_org_status', ['organization_id', 'status'])
@Index('IDX_workflows_org_category', ['organization_id', 'category'])
export class Workflow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ length: 100, nullable: true })
  category: string | null;

  /** Semantic version of the published graph (`1.0.0`). */
  @Column({ length: 50, default: '1.0.0' })
  version: string;

  @Column({ type: 'varchar', length: 40, default: 'draft' })
  status: WorkflowLifecycleStatus;

  @Column({ type: 'varchar', length: 40, default: 'manual' })
  trigger_type: WorkflowTriggerType;

  @Column({ type: 'simple-json', nullable: true })
  trigger_config: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  variables: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  ui_schema: Record<string, any> | null;

  /** The editable graph (nodes + edges) as supplied by the client. */
  @Column({ type: 'simple-json', default: '{}' })
  definition: Record<string, any>;

  /** Result of `compileWorkflow`, produced on publish. */
  @Column({ type: 'simple-json', nullable: true })
  compiled_definition: Record<string, any> | null;

  @Column({ default: 3600 })
  timeout_seconds: number;

  @Column({ default: 3 })
  max_retries: number;

  @Column({ type: 'simple-json', nullable: true })
  retry_policy: Record<string, any> | null;

  @Column({ default: true })
  enable_persistence: boolean;

  @Column({ default: false })
  enable_concurrency_control: boolean;

  @Column({ default: 1 })
  max_concurrent_executions: number;

  @Column({ type: 'simple-json', nullable: true })
  tags: Record<string, any> | null;

  @Column({ nullable: true })
  published_at: Date | null;

  @Column({ nullable: true })
  last_executed_at: Date | null;

  @Column({ default: 0 })
  execution_count: number;

  @Column({ default: 0 })
  success_count: number;

  @Column({ default: 0 })
  failure_count: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => WorkflowNode, (node) => node.workflow)
  nodes: WorkflowNode[];

  @OneToMany(() => WorkflowVersion, (version) => version.workflow)
  versions: WorkflowVersion[];
}

/**
 * Immutable snapshot of a published workflow graph. The same table also
 * stores snapshots of definition engine workflows (`definition_id`).
 */
@Entity('workflow_versions')
@Index('IDX_workflow_versions_workflow', ['workflow_id', 'version'])
@Index('IDX_workflow_versions_definition', ['definition_id', 'version'])
export class WorkflowVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Graph engine: the workflow this version belongs to. */
  @Column({ type: 'uuid', nullable: true })
  workflow_id: string | null;

  /** Definition engine: the definition this version belongs to. */
  @Column({ type: 'uuid', nullable: true })
  definition_id: string | null;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'simple-json', default: '{}' })
  definition: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  compiled_definition: Record<string, any> | null;

  @Column({ type: 'text', nullable: true })
  changelog: string | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => Workflow, (workflow) => workflow.versions, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'workflow_id' })
  workflow: Workflow | null;
}

/** A single node of a workflow graph. */
@Entity('workflow_nodes')
@Check(
  'CHK_workflow_nodes_type',
  "type IN ('start','end','task','condition','parallel','merge','delay','human_task','script','api_call','webhook','sub_workflow','loop','switch','error_handler')",
)
@Index('IDX_workflow_nodes_workflow', ['workflow_id', 'node_id'])
export class WorkflowNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workflow_id: string;

  /** Stable node key inside the graph definition. */
  @Column({ length: 100 })
  node_id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 40 })
  type: NodeType;

  @Column({ type: 'simple-json', nullable: true })
  config: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  ui_position: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  input_schema: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  output_schema: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  retry_policy: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  timeout_policy: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  error_handler: Record<string, any> | null;

  @Column({ default: 0 })
  order_index: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Workflow, (workflow) => workflow.nodes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'workflow_id' })
  workflow: Workflow;

  @OneToMany(() => WorkflowEdge, (edge) => edge.source_node)
  outgoing_edges: WorkflowEdge[];

  @OneToMany(() => WorkflowEdge, (edge) => edge.target_node)
  incoming_edges: WorkflowEdge[];
}

/** A directed connection between two nodes of a workflow graph. */
@Entity('workflow_edges')
@Index('IDX_workflow_edges_workflow', ['workflow_id'])
@Index('IDX_workflow_edges_nodes', ['source_node_id', 'target_node_id'])
export class WorkflowEdge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workflow_id: string;

  @Column({ type: 'uuid' })
  source_node_id: string;

  @Column({ length: 100, default: 'default' })
  source_port: string;

  @Column({ type: 'uuid' })
  target_node_id: string;

  @Column({ length: 100, default: 'default' })
  target_port: string;

  /** Optional guard evaluated before the edge is taken. */
  @Column({ type: 'simple-json', nullable: true })
  condition: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  ui_path: Record<string, any> | null;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => WorkflowNode, (node) => node.outgoing_edges, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'source_node_id' })
  source_node: WorkflowNode;

  @ManyToOne(() => WorkflowNode, (node) => node.incoming_edges, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'target_node_id' })
  target_node: WorkflowNode;
}

/** Ledger row describing how a single node behaved during an execution. */
@Entity('node_executions')
@Check(
  'CHK_node_executions_status',
  "status IN ('pending','running','waiting','completed','failed','skipped')",
)
@Index('IDX_node_executions_execution', ['execution_id', 'node_id'])
@Index('IDX_node_executions_execution_status', ['execution_id', 'status'])
export class NodeExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  execution_id: string;

  @Column({ length: 100 })
  node_id: string;

  @Column({ length: 255 })
  node_name: string;

  @Column({ type: 'varchar', length: 40 })
  node_type: NodeType;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: NodeExecutionStatus;

  @Column({ type: 'simple-json', nullable: true })
  input_data: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  output_data: Record<string, any> | null;

  @Column({ type: 'text', nullable: true })
  error_message: string | null;

  @Column({ type: 'simple-json', nullable: true })
  error_details: Record<string, any> | null;

  @Column({ nullable: true })
  started_at: Date | null;

  @Column({ nullable: true })
  completed_at: Date | null;

  @Column({ nullable: true })
  duration_ms: number | null;

  @Column({ default: 0 })
  retry_count: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any> | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  /** The execution this node run belongs to. */
  @ManyToOne(() => WorkflowExecution, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'execution_id' })
  execution: WorkflowExecution;
}

/** A unit of human work produced by a `human_task` node. */
@Entity('workflow_tasks')
@Check(
  'CHK_workflow_tasks_status',
  "status IN ('pending','assigned','in_progress','completed','rejected','escalated','expired')",
)
@Index('IDX_workflow_tasks_execution', ['execution_id', 'status'])
@Index('IDX_workflow_tasks_assignee', ['assignee_id', 'status'])
@Index('IDX_workflow_tasks_org_status', ['organization_id', 'status'])
@Index('IDX_workflow_tasks_due', ['due_date'])
export class WorkflowTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  execution_id: string;

  @Column({ length: 100 })
  node_id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 40, default: 'pending' })
  status: TaskStatus;

  @Column({ type: 'simple-json', nullable: true })
  form_schema: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  form_data: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  result_data: Record<string, any> | null;

  @Column({ type: 'varchar', length: 20, default: 'normal' })
  priority: 'low' | 'normal' | 'high' | 'urgent';

  @Column({ type: 'uuid', nullable: true })
  assignee_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @Column({ nullable: true })
  due_date: Date | null;

  @Column({ nullable: true })
  claimed_at: Date | null;

  @Column({ nullable: true })
  completed_at: Date | null;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => WorkflowTaskComment, (comment) => comment.task)
  comments: WorkflowTaskComment[];

  @OneToMany(() => WorkflowTaskAttachment, (attachment) => attachment.task)
  attachments: WorkflowTaskAttachment[];
}

/** Free-text comment on a human task. */
@Entity('workflow_task_comments')
@Index('IDX_workflow_task_comments_task', ['task_id', 'created_at'])
export class WorkflowTaskComment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  task_id: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'uuid' })
  author_id: string;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => WorkflowTask, (task) => task.comments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'task_id' })
  task: WorkflowTask;
}

/** File attached to a human task. */
@Entity('workflow_task_attachments')
@Index('IDX_workflow_task_attachments_task', ['task_id'])
export class WorkflowTaskAttachment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  task_id: string;

  @Column({ length: 255 })
  file_name: string;

  @Column({ length: 500 })
  file_url: string;

  @Column({ length: 100 })
  mime_type: string;

  @Column({ type: 'bigint' })
  file_size: number;

  @Column({ type: 'uuid' })
  uploaded_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => WorkflowTask, (task) => task.attachments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'task_id' })
  task: WorkflowTask;
}

/** Cron driven trigger of a graph workflow. */
@Entity('workflow_schedules')
@Index('IDX_workflow_schedules_workflow', ['workflow_id', 'is_active'])
@Index('IDX_workflow_schedules_next_run', ['next_run_at'])
export class WorkflowSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  workflow_id: string;

  @Column({ length: 100 })
  name: string;

  /** Standard 5 field cron expression (minute hour dom month dow). */
  @Column({ length: 100 })
  cron_expression: string;

  @Column({ type: 'simple-json', nullable: true })
  trigger_config: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  input_data: Record<string, any> | null;

  @Column({ default: true })
  is_active: boolean;

  @Column({ nullable: true })
  last_run_at: Date | null;

  @Column({ nullable: true })
  next_run_at: Date | null;

  @Column({ default: 0 })
  run_count: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
