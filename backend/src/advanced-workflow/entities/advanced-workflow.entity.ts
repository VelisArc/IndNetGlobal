import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
  OneToOne,
  Unique,
} from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Document } from '../../document/entities';

export enum WorkflowCategory {
  PROCUREMENT = 'procurement',
  APPROVAL = 'approval',
  ONBOARDING = 'onboarding',
  COMPLIANCE = 'compliance',
  QUALITY = 'quality',
  LOGISTICS = 'logistics',
  FINANCE = 'finance',
  HR = 'hr',
  IT = 'it',
  CUSTOM = 'custom',
}

export enum WorkflowStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ACTIVE = 'active',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum WorkflowInstanceStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  WAITING = 'waiting',
  SUSPENDED = 'suspended',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TERMINATED = 'terminated',
}

export enum NodeType {
  START = 'start',
  END = 'end',
  TASK = 'task',
  APPROVAL = 'approval',
  DECISION = 'decision',
  PARALLEL_GATEWAY = 'parallel_gateway',
  EXCLUSIVE_GATEWAY = 'exclusive_gateway',
  INCLUSIVE_GATEWAY = 'inclusive_gateway',
  EVENT_GATEWAY = 'event_gateway',
  SUB_PROCESS = 'sub_process',
  CALL_ACTIVITY = 'call_activity',
  SCRIPT = 'script',
  SERVICE_TASK = 'service_task',
  USER_TASK = 'user_task',
  MANUAL_TASK = 'manual_task',
  BUSINESS_RULE = 'business_rule',
  TIMER = 'timer',
  SIGNAL = 'signal',
  MESSAGE = 'message',
  TERMINATE = 'terminate',
  ERROR = 'error',
  ESCALATION = 'escalation',
  COMPENSATION = 'compensation',
}

export enum TaskStatus {
  CREATED = 'created',
  ASSIGNED = 'assigned',
  CLAIMED = 'claimed',
  IN_PROGRESS = 'in_progress',
  WAITING = 'waiting',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  ESCALATED = 'escalated',
  DELEGATED = 'delegated',
  EXPIRED = 'expired',
}

export enum TaskPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
  CRITICAL = 'critical',
}

export enum AssignmentType {
  USER = 'user',
  ROLE = 'role',
  GROUP = 'group',
  EXPRESSION = 'expression',
  EXTERNAL = 'external',
}

export enum SLAType {
  RESPONSE = 'response',
  RESOLUTION = 'resolution',
  COMPLETION = 'completion',
}

export enum EscalationAction {
  REASSIGN = 'reassign',
  NOTIFY_MANAGER = 'notify_manager',
  NOTIFY_ADMIN = 'notify_admin',
  AUTO_APPROVE = 'auto_approve',
  AUTO_REJECT = 'auto_reject',
  EXECUTE_SCRIPT = 'execute_script',
  CALL_WEBHOOK = 'call_webhook',
}

@Entity('workflow_definitions')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'category'])
@Index(['organization_id', 'version'])
@Unique(['organization_id', 'key', 'version'])
export class WorkflowDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({
    type: 'enum',
    enum: WorkflowCategory,
    default: WorkflowCategory.CUSTOM,
  })
  category: WorkflowCategory;

  @Column({
    type: 'enum',
    enum: WorkflowStatus,
    default: WorkflowStatus.DRAFT,
  })
  status: WorkflowStatus;

  @Column({ type: 'jsonb', nullable: true })
  bpmn_xml: string;

  @Column({ type: 'jsonb', nullable: true })
  diagram_json: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  form_schema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  ui_schema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  variables_schema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    async_execution: boolean;
    history_level: 'none' | 'activity' | 'audit' | 'full';
    enable_persistence: boolean;
    max_instances: number;
    default_priority: TaskPriority;
    timezone: string;
    locale: string;
    auto_claim: boolean;
    enable_delegation: boolean;
    enable_escalation: boolean;
    sla_enabled: boolean;
    notification_enabled: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  sla_config: {
    default_sla_hours: number;
    business_hours_only: boolean;
    timezone: string;
    escalation_rules: Array<{
      id: string;
      name: string;
      trigger: 'response_time' | 'resolution_time' | 'completion_time';
      threshold_hours: number;
      actions: Array<{
        type: EscalationAction;
        parameters: Record<string, any>;
      }>;
      notify_roles: string[];
      notify_users: string[];
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  ai_config: {
    enabled: boolean;
    routing_model: string;
    prediction_enabled: boolean;
    auto_assignment: boolean;
    priority_prediction: boolean;
    duration_prediction: boolean;
    anomaly_detection: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  integration_config: {
    webhooks: Array<{
      event: string;
      url: string;
      headers: Record<string, string>;
      retry_policy: Record<string, any>;
    }>;
    external_systems: Array<{
      name: string;
      type: string;
      config: Record<string, any>;
    }>;
  };

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @Column({ name: 'published_by', type: 'uuid', nullable: true })
  published_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'published_by' })
  publisher: User;

  @Column({ name: 'published_at', type: 'timestamp', nullable: true })
  published_at: Date;

  @Column({ name: 'is_template', type: 'boolean', default: false })
  is_template: boolean;

  @Column({ name: 'template_id', type: 'uuid', nullable: true })
  template_id: string;

  @Column({ name: 'parent_definition_id', type: 'uuid', nullable: true })
  parent_definition_id: string;

  @Column({ type: 'text', array: true, default: [] })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;

  @OneToMany(() => WorkflowNode, node => node.definition)
  nodes: WorkflowNode[];

  @OneToMany(() => WorkflowTransition, transition => transition.definition)
  transitions: WorkflowTransition[];

  @OneToMany(() => WorkflowInstance, instance => instance.definition)
  instances: WorkflowInstance[];
}

@Entity('workflow_nodes')
@Index(['definition_id', 'node_key'])
@Unique(['definition_id', 'node_key'])
export class WorkflowNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'definition_id', type: 'uuid' })
  definition_id: string;

  @ManyToOne(() => WorkflowDefinition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'definition_id' })
  definition: WorkflowDefinition;

  @Column({ name: 'node_key', length: 100 })
  node_key: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: NodeType,
  })
  type: NodeType;

  @Column({ type: 'jsonb', nullable: true })
  position: { x: number; y: number };

  @Column({ type: 'jsonb', nullable: true })
  dimensions: { width: number; height: number };

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  // Task-specific configuration
  @Column({ type: 'jsonb', nullable: true })
  task_config: {
    assignee_type: AssignmentType;
    assignee_expression: string;
    assignee_users: string[];
    assignee_roles: string[];
    assignee_groups: string[];
    candidate_users: string[];
    candidate_groups: string[];
    form_key: string;
    form_fields: Record<string, any>;
    due_date_expression: string;
    priority: TaskPriority;
    category: string;
    skip_if_completed: boolean;
    allow_reassignment: boolean;
    allow_delegation: boolean;
    completion_condition: string;
    multi_instance: {
      type: 'sequential' | 'parallel';
      collection_expression: string;
      element_variable: string;
      completion_condition: string;
    };
  };

  // Approval-specific configuration
  @Column({ type: 'jsonb', nullable: true })
  approval_config: {
    required_approvers: number;
    approval_type: 'all' | 'any' | 'majority' | 'consensus' | 'weighted';
    approver_selection: 'static' | 'dynamic' | 'hierarchy' | 'role_based';
    approver_expression: string;
    allow_rejection: boolean;
    rejection_action: 'terminate' | 'return_to_previous' | 'escalate';
    delegation_enabled: boolean;
    escalation_enabled: boolean;
  };

  // Decision-specific configuration
  @Column({ type: 'jsonb', nullable: true })
  decision_config: {
    decision_type: 'exclusive' | 'inclusive' | 'complex';
    rules: Array<{
      id: string;
      name: string;
      condition: string;
      priority: number;
      output_path: string;
    }>;
    default_path: string;
    evaluate_all: boolean;
  };

  // Gateway-specific configuration
  @Column({ type: 'jsonb', nullable: true })
  gateway_config: {
    gateway_type: 'parallel' | 'exclusive' | 'inclusive' | 'event';
    split_condition: string;
    join_condition: string;
    event_subscriptions: string[];
  };

  // Sub-process configuration
  @Column({ name: 'sub_process_definition_id', type: 'uuid', nullable: true })
  sub_process_definition_id: string;

  @ManyToOne(() => WorkflowDefinition, { nullable: true })
  @JoinColumn({ name: 'sub_process_definition_id' })
  subProcessDefinition: WorkflowDefinition;

  // Service task configuration
  @Column({ type: 'jsonb', nullable: true })
  service_config: {
    service_type: 'http' | 'script' | 'function' | 'external' | 'ai_model';
    endpoint: string;
    method: string;
    headers: Record<string, string>;
    request_mapping: Record<string, string>;
    response_mapping: Record<string, string>;
    timeout_seconds: number;
    retry_policy: {
      max_attempts: number;
      backoff_seconds: number;
      exponential_backoff: boolean;
      retry_on: string[];
    };
    circuit_breaker: {
      enabled: boolean;
      failure_threshold: number;
      reset_timeout_seconds: number;
    };
    async: boolean;
  };

  // Timer configuration
  @Column({ type: 'jsonb', nullable: true })
  timer_config: {
    timer_type: 'duration' | 'date' | 'cycle' | 'cron';
    duration_expression: string;
    date_expression: string;
    cycle_expression: string;
    cron_expression: string;
    timezone: string;
    repeat_limit: number;
  };

  // Business rule configuration
  @Column({ type: 'jsonb', nullable: true })
  rule_config: {
    rule_set_id: string;
    rule_engine: 'drools' | 'easy_rules' | 'json_logic' | 'custom';
    input_mapping: Record<string, string>;
    output_mapping: Record<string, string>;
  };

  @Column({ name: 'is_active', type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}

@Entity('workflow_transitions')
@Index(['definition_id', 'source_node_id'])
@Index(['definition_id', 'target_node_id'])
export class WorkflowTransition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'definition_id', type: 'uuid' })
  definition_id: string;

  @ManyToOne(() => WorkflowDefinition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'definition_id' })
  definition: WorkflowDefinition;

  @Column({ name: 'source_node_id', type: 'uuid' })
  source_node_id: string;

  @ManyToOne(() => WorkflowNode, { nullable: true })
  @JoinColumn({ name: 'source_node_id' })
  sourceNode: WorkflowNode;

  @Column({ name: 'target_node_id', type: 'uuid' })
  target_node_id: string;

  @ManyToOne(() => WorkflowNode, { nullable: true })
  @JoinColumn({ name: 'target_node_id' })
  targetNode: WorkflowNode;

  @Column({ name: 'transition_key', length: 100 })
  transition_key: string;

  @Column({ length: 200, nullable: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  condition: string;

  @Column({ name: 'condition_type', type: 'enum', enum: ['expression', 'script', 'rule', 'always'], default: 'always' })
  condition_type: 'expression' | 'script' | 'rule' | 'always';

  @Column({ name: 'is_default', type: 'boolean', default: false })
  is_default: boolean;

  @Column({ name: 'execution_order', type: 'int', default: 0 })
  execution_order: number;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}

export enum InstanceState {
  INITIALIZING = 'initializing',
  EXECUTING = 'executing',
  WAITING = 'waiting',
  SUSPENDED = 'suspended',
  COMPLETING = 'completing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TERMINATED = 'terminated',
  COMPENSATING = 'compensating',
}

@Entity('workflow_instances')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'definition_id'])
@Index(['organization_id', 'business_key'])
@Index(['organization_id', 'created_at'])
@Index(['parent_instance_id'])
@Index(['correlation_id'])
export class WorkflowInstance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'definition_id', type: 'uuid' })
  definition_id: string;

  @ManyToOne(() => WorkflowDefinition, { nullable: true })
  @JoinColumn({ name: 'definition_id' })
  definition: WorkflowDefinition;

  @Column({ name: 'definition_version', type: 'int' })
  definition_version: number;

  @Column({ name: 'business_key', length: 200, nullable: true })
  business_key: string;

  @Column({ name: 'correlation_id', length: 200, nullable: true })
  correlation_id: string;

  @Column({ name: 'parent_instance_id', type: 'uuid', nullable: true })
  parent_instance_id: string;

  @ManyToOne(() => WorkflowInstance, { nullable: true })
  @JoinColumn({ name: 'parent_instance_id' })
  parentInstance: WorkflowInstance;

  @Column({ name: 'root_instance_id', type: 'uuid', nullable: true })
  root_instance_id: string;

  @Column({
    type: 'enum',
    enum: WorkflowInstanceStatus,
    default: WorkflowInstanceStatus.PENDING,
  })
  status: WorkflowInstanceStatus;

  @Column({
    type: 'enum',
    enum: InstanceState,
    default: InstanceState.INITIALIZING,
  })
  state: InstanceState;

  @Column({ name: 'current_node_ids', type: 'uuid', array: true, default: [] })
  current_node_ids: string[];

  @Column({ name: 'completed_node_ids', type: 'uuid', array: true, default: [] })
  completed_node_ids: string[];

  @Column({ name: 'failed_node_ids', type: 'uuid', array: true, default: [] })
  failed_node_ids: string[];

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  transient_variables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  execution_context: Record<string, any>;

  @Column({ name: 'started_by', type: 'uuid', nullable: true })
  started_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'started_by' })
  starter: User;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ name: 'last_activity_at', type: 'timestamp', nullable: true })
  last_activity_at: Date;

  @Column({ name: 'suspended_at', type: 'timestamp', nullable: true })
  suspended_at: Date;

  @Column({ name: 'suspended_by', type: 'uuid', nullable: true })
  suspended_by: string;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  error_message: string;

  @Column({ name: 'error_node_id', type: 'uuid', nullable: true })
  error_node_id: string;

  @Column({ name: 'retry_count', type: 'int', default: 0 })
  retry_count: number;

  @Column({ name: 'max_retries', type: 'int', default: 3 })
  max_retries: number;

  @Column({ name: 'priority', type: 'enum', enum: TaskPriority, default: TaskPriority.MEDIUM })
  priority: TaskPriority;

  @Column({ name: 'due_date', type: 'timestamp', nullable: true })
  due_date: Date;

  @Column({ name: 'sla_due_date', type: 'timestamp', nullable: true })
  sla_due_date: Date;

  @Column({ name: 'sla_status', type: 'enum', enum: ['on_track', 'at_risk', 'breached', 'paused'], default: 'on_track' })
  sla_status: 'on_track' | 'at_risk' | 'breached' | 'paused';

  @Column({ type: 'jsonb', nullable: true })
  sla_tracking: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  ai_insights: {
    predicted_duration: number;
    predicted_outcome: string;
    risk_score: number;
    recommended_actions: string[];
    anomaly_detected: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;

  @OneToMany(() => WorkflowTask, task => task.instance)
  tasks: WorkflowTask[];

  @OneToMany(() => WorkflowInstance, instance => instance.parentInstance)
  childInstances: WorkflowInstance[];
}

@Entity('workflow_tasks')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'assignee_id'])
@Index(['instance_id', 'node_id'])
@Index(['organization_id', 'due_date'])
@Index(['organization_id', 'created_at'])
export class WorkflowTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'instance_id', type: 'uuid' })
  instance_id: string;

  @ManyToOne(() => WorkflowInstance, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'instance_id' })
  instance: WorkflowInstance;

  @Column({ name: 'definition_id', type: 'uuid' })
  definition_id: string;

  @ManyToOne(() => WorkflowDefinition, { nullable: true })
  @JoinColumn({ name: 'definition_id' })
  definition: WorkflowDefinition;

  @Column({ name: 'node_id', type: 'uuid' })
  node_id: string;

  @ManyToOne(() => WorkflowNode, { nullable: true })
  @JoinColumn({ name: 'node_id' })
  node: WorkflowNode;

  @Column({ name: 'task_key', length: 100 })
  task_key: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: TaskStatus,
    default: TaskStatus.CREATED,
  })
  status: TaskStatus;

  @Column({
    type: 'enum',
    enum: TaskPriority,
    default: TaskPriority.MEDIUM,
  })
  priority: TaskPriority;

  @Column({ name: 'assignee_type', type: 'enum', enum: AssignmentType, nullable: true })
  assignee_type: AssignmentType;

  @Column({ name: 'assignee_id', type: 'uuid', nullable: true })
  assignee_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ name: 'candidate_users', type: 'uuid', array: true, default: [] })
  candidate_users: string[];

  @Column({ name: 'candidate_groups', type: 'text', array: true, default: [] })
  candidate_groups: string[];

  @Column({ name: 'claimed_at', type: 'timestamp', nullable: true })
  claimed_at: Date;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ name: 'due_date', type: 'timestamp', nullable: true })
  due_date: Date;

  @Column({ name: 'sla_due_date', type: 'timestamp', nullable: true })
  sla_due_date: Date;

  @Column({ name: 'sla_status', type: 'enum', enum: ['on_track', 'at_risk', 'breached', 'paused'], default: 'on_track' })
  sla_status: 'on_track' | 'at_risk' | 'breached' | 'paused';

  @Column({ name: 'form_data', type: 'jsonb', nullable: true })
  form_data: Record<string, any>;

  @Column({ name: 'output_data', type: 'jsonb', nullable: true })
  output_data: Record<string, any>;

  @Column({ name: 'completed_by', type: 'uuid', nullable: true })
  completed_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'completed_by' })
  completer: User;

  @Column({ name: 'completed_action', length: 100, nullable: true })
  completed_action: string;

  @Column({ name: 'delegated_from_id', type: 'uuid', nullable: true })
  delegated_from_id: string;

  @ManyToOne(() => WorkflowTask, { nullable: true })
  @JoinColumn({ name: 'delegated_from_id' })
  delegatedFrom: WorkflowTask;

  @Column({ name: 'delegated_to_id', type: 'uuid', nullable: true })
  delegated_to_id: string;

  @ManyToOne(() => WorkflowTask, { nullable: true })
  @JoinColumn({ name: 'delegated_to_id' })
  delegatedTo: WorkflowTask;

  @Column({ name: 'escalated', type: 'boolean', default: false })
  escalated: boolean;

  @Column({ name: 'escalated_at', type: 'timestamp', nullable: true })
  escalated_at: Date;

  @Column({ name: 'escalation_level', type: 'int', default: 0 })
  escalation_level: number;

  @Column({ name: 'parent_task_id', type: 'uuid', nullable: true })
  parent_task_id: string;

  @ManyToOne(() => WorkflowTask, { nullable: true })
  @JoinColumn({ name: 'parent_task_id' })
  parentTask: WorkflowTask;

  @Column({ name: 'multi_instance_index', type: 'int', nullable: true })
  multi_instance_index: number;

  @Column({ name: 'execution_time_ms', type: 'bigint', default: 0 })
  execution_time_ms: number;

  @Column({ name: 'wait_time_ms', type: 'bigint', default: 0 })
  wait_time_ms: number;

  @Column({ type: 'jsonb', nullable: true })
  attachments: Array<{
    id: string;
    name: string;
    url: string;
    type: string;
    size: number;
    uploaded_by: string;
    uploaded_at: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  comments: Array<{
    id: string;
    author_id: string;
    author_name: string;
    content: string;
    type: 'comment' | 'note' | 'system';
    created_at: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  history: Array<{
    timestamp: Date;
    from_status: TaskStatus;
    to_status: TaskStatus;
    actor_id: string;
    actor_name: string;
    action: string;
    details: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;
}

export interface WorkflowDefinitionDTO {
  key: string;
  name: string;
  description?: string;
  category: WorkflowCategory;
  bpmn_xml?: string;
  diagram_json?: Record<string, any>;
  form_schema?: Record<string, any>;
  ui_schema?: Record<string, any>;
  variables_schema?: Record<string, any>;
  configuration?: Partial<WorkflowDefinition['configuration']>;
  sla_config?: Partial<WorkflowDefinition['sla_config']>;
  ai_config?: Partial<WorkflowDefinition['ai_config']>;
  integration_config?: Partial<WorkflowDefinition['integration_config']>;
  tags?: string[];
  metadata?: Record<string, any>;
  is_template?: boolean;
  template_id?: string;
}

export interface WorkflowInstanceDTO {
  definition_id: string;
  business_key?: string;
  correlation_id?: string;
  variables?: Record<string, any>;
  priority?: TaskPriority;
  due_date?: Date;
  started_by?: string;
}

export interface WorkflowTaskDTO {
  instance_id: string;
  node_id: string;
  name: string;
  description?: string;
  assignee_id?: string;
  candidate_users?: string[];
  candidate_groups?: string[];
  priority?: TaskPriority;
  due_date?: Date;
  form_data?: Record<string, any>;
}

export interface WorkflowExecutionResult {
  instance: WorkflowInstance;
  tasks: WorkflowTask[];
  next_nodes: WorkflowNode[];
  completed: boolean;
}
