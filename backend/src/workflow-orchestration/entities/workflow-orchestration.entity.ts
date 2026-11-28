import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum WorkflowStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum WorkflowVersionStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
}

export enum WorkflowInstanceStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TERMINATED = 'terminated',
}

export enum TaskStatus {
  PENDING = 'pending',
  ASSIGNED = 'assigned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  ESCALATED = 'escalated',
  DELEGATED = 'delegated',
}

export enum TaskType {
  USER = 'user',
  SERVICE = 'service',
  SCRIPT = 'script',
  DECISION = 'decision',
  PARALLEL = 'parallel',
  SUBPROCESS = 'subprocess',
  TIMER = 'timer',
  EVENT = 'event',
  MANUAL = 'manual',
}

export enum GatewayType {
  EXCLUSIVE = 'exclusive',
  INCLUSIVE = 'inclusive',
  PARALLEL = 'parallel',
  EVENT_BASED = 'event_based',
}

export enum EventType {
  START = 'start',
  END = 'end',
  TIMER = 'timer',
  MESSAGE = 'message',
  SIGNAL = 'signal',
  ERROR = 'error',
  ESCALATION = 'escalation',
  COMPENSATION = 'compensation',
  LINK = 'link',
}

@Entity('orchestration_workflow_definitions')
@Index(['organizationId', 'key'])
@Index(['status', 'version'])
export class WorkflowDefinitionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: WorkflowStatus, default: WorkflowStatus.DRAFT })
  status: WorkflowStatus;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'jsonb' })
  bpmnXml: string;

  @Column({ type: 'jsonb', nullable: true })
  diagramJson: any;

  @Column({ type: 'jsonb', nullable: true })
  variablesSchema: {
    properties: Record<string, any>;
    required: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    historyTimeToLive?: number;
    executionTimeout?: number;
    maxInstances?: number;
    tenantIsolation?: boolean;
    asyncContinuations?: boolean;
    jobExecutorEnabled?: boolean;
    category?: string;
    isTemplate?: boolean;
    isActive?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @OneToMany(() => WorkflowVersionEntity, v => v.workflow)
  versions: WorkflowVersionEntity[];

  @OneToMany(() => WorkflowInstanceEntity, i => i.workflow)
  instances: WorkflowInstanceEntity[];
}

@Entity('workflow_versions')
@Index(['workflowId', 'version'])
export class WorkflowVersionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workflowId: string;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'enum', enum: WorkflowVersionStatus, default: WorkflowVersionStatus.DRAFT })
  status: WorkflowVersionStatus;

  @Column({ type: 'jsonb' })
  bpmnXml: string;

  @Column({ type: 'jsonb', nullable: true })
  diagramJson: any;

  @Column({ type: 'text', nullable: true })
  changelog: string;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => WorkflowDefinitionEntity, w => w.versions)
  @JoinColumn({ name: 'workflow_id' })
  workflow: WorkflowDefinitionEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;
}

@Entity('orchestration_workflow_instances')
@Index(['workflowId', 'status'])
@Index(['organizationId', 'businessKey'])
@Index(['parentInstanceId'])
export class WorkflowInstanceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workflowId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100, nullable: true })
  businessKey: string;

  @Column({ type: 'enum', enum: WorkflowInstanceStatus, default: WorkflowInstanceStatus.PENDING })
  status: WorkflowInstanceStatus;

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  parentInstanceId: string;

  @Column({ type: 'uuid', nullable: true })
  superExecutionId: string;

  @Column({ type: 'uuid', nullable: true })
  startedById: string;

  @Column({ type: 'uuid', nullable: true })
  tenantId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ nullable: true })
  failedAt: Date;

  @ManyToOne(() => WorkflowDefinitionEntity, w => w.instances)
  @JoinColumn({ name: 'workflow_id' })
  workflow: WorkflowDefinitionEntity;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'started_by' })
  startedBy: User;

  @ManyToOne(() => WorkflowInstanceEntity)
  @JoinColumn({ name: 'parent_instance_id' })
  parentInstance: WorkflowInstanceEntity;

  @OneToMany(() => WorkflowInstanceEntity, i => i.parentInstance)
  childInstances: WorkflowInstanceEntity[];

  @OneToMany(() => WorkflowTaskEntity, t => t.instance)
  tasks: WorkflowTaskEntity[];

  @OneToMany(() => WorkflowExecutionLogEntity, l => l.instance)
  executionLogs: WorkflowExecutionLogEntity[];

  @OneToMany(() => WorkflowVariableEntity, v => v.instance)
  variablesHistory: WorkflowVariableEntity[];
}

@Entity('orchestration_workflow_tasks')
@Index(['instanceId', 'status'])
@Index(['assigneeId', 'status'])
@Index(['definitionKey', 'status'])
export class WorkflowTaskEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  instanceId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  definitionKey: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'enum', enum: TaskType })
  type: TaskType;

  @Column({ type: 'enum', enum: TaskStatus, default: TaskStatus.PENDING })
  status: TaskStatus;

  @Column({ type: 'jsonb', nullable: true })
  inputVariables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  outputVariables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    formKey?: string;
    candidateUsers?: string[];
    candidateGroups?: string[];
    dueDate?: string;
    priority?: number;
    retryPolicy?: {
      maxRetries: number;
      retryDelay: number;
      retryExponentialBackoff: boolean;
    };
    serviceConfig?: Record<string, any>;
    script?: string;
    decisionTableId?: string;
  };

  @Column({ type: 'uuid', nullable: true })
  assigneeId: string;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  completedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  claimedAt: Date;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ nullable: true })
  dueDate: Date;

  @Column({ nullable: true })
  followUpDate: Date;

  @ManyToOne(() => WorkflowInstanceEntity, i => i.tasks)
  @JoinColumn({ name: 'instance_id' })
  instance: WorkflowInstanceEntity;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @OneToMany(() => WorkflowTaskHistoryEntity, h => h.task)
  history: WorkflowTaskHistoryEntity[];

  @OneToMany(() => WorkflowTaskCommentEntity, c => c.task)
  comments: WorkflowTaskCommentEntity[];

  @OneToMany(() => WorkflowTaskAttachmentEntity, a => a.task)
  attachments: WorkflowTaskAttachmentEntity[];
}

@Entity('workflow_task_history')
@Index(['taskId', 'createdAt'])
export class WorkflowTaskHistoryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  taskId: string;

  @Column({ length: 50 })
  action: string;

  @Column({ type: 'uuid', nullable: true })
  userId: string;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => WorkflowTaskEntity, t => t.history)
  @JoinColumn({ name: 'task_id' })
  task: WorkflowTaskEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;
}

@Entity('workflow_task_comments')
export class WorkflowTaskCommentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  taskId: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'text' })
  comment: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => WorkflowTaskEntity, t => t.comments)
  @JoinColumn({ name: 'task_id' })
  task: WorkflowTaskEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;
}

@Entity('workflow_task_attachments')
export class WorkflowTaskAttachmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  taskId: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ length: 255 })
  filename: string;

  @Column({ length: 100 })
  mimeType: string;

  @Column({ type: 'bigint' })
  size: number;

  @Column({ length: 500 })
  storagePath: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => WorkflowTaskEntity, t => t.attachments)
  @JoinColumn({ name: 'task_id' })
  task: WorkflowTaskEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;
}

@Entity('workflow_execution_logs')
@Index(['instanceId', 'createdAt'])
@Index(['activityId', 'createdAt'])
export class WorkflowExecutionLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  instanceId: string;

  @Column({ length: 100 })
  activityId: string;

  @Column({ length: 100 })
  activityName: string;

  @Column({ length: 50 })
  activityType: string;

  @Column({ length: 20 })
  eventType: string;

  @Column({ type: 'jsonb', nullable: true })
  variablesBefore: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  variablesAfter: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'text', nullable: true })
  errorStack: string;

  @Column({ type: 'bigint', default: 0 })
  executionTimeMs: number;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => WorkflowInstanceEntity, i => i.executionLogs)
  @JoinColumn({ name: 'instance_id' })
  instance: WorkflowInstanceEntity;
}

@Entity('workflow_variables')
@Index(['instanceId', 'name'])
export class WorkflowVariableEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  instanceId: string;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  value: string;

  @Column({ length: 50 })
  type: string;

  @Column({ type: 'uuid', nullable: true })
  taskId: string;

  @Column({ type: 'uuid', nullable: true })
  executionId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => WorkflowInstanceEntity, i => i.variablesHistory)
  @JoinColumn({ name: 'instance_id' })
  instance: WorkflowInstanceEntity;
}

@Entity('workflow_decision_tables')
@Index(['organizationId', 'key'])
export class WorkflowDecisionTableEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  hitPolicy: 'UNIQUE' | 'ANY' | 'PRIORITY' | 'FIRST' | 'COLLECT';

  @Column({ type: 'jsonb' })
  inputs: Array<{
    id: string;
    name: string;
    type: string;
    expression: string;
  }>;

  @Column({ type: 'jsonb' })
  outputs: Array<{
    id: string;
    name: string;
    type: string;
  }>;

  @Column({ type: 'jsonb' })
  rules: Array<{
    inputEntries: Record<string, string>;
    outputEntries: Record<string, string>;
    annotations?: Record<string, string>;
  }>;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;
}

@Entity('workflow_jobs')
@Index(['type', 'status', 'nextRunAt'])
@Index(['instanceId', 'type'])
export class WorkflowJobEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  type: string;

  @Column({ type: 'uuid', nullable: true })
  instanceId: string;

  @Column({ type: 'uuid', nullable: true })
  executionId: string;

  @Column({ type: 'uuid', nullable: true })
  taskId: string;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string;

  @Column({ length: 50 })
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

  @Column({ type: 'jsonb', nullable: true })
  payload: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  retries: number;

  @Column({ type: 'int', default: 3 })
  maxRetries: number;

  @Column({ nullable: true })
  nextRunAt: Date;

  @Column({ nullable: true })
  lockedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  lockedById: string;

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;
}

@Entity('workflow_deployments')
export class WorkflowDeploymentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'jsonb' })
  resources: Array<{
    name: string;
    content: string;
    type: 'bpmn' | 'dmn' | 'form' | 'script';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  tenantId: string;

  @Column({ type: 'uuid', nullable: true })
  deployedById: string;

  @CreateDateColumn()
  deployedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'deployed_by' })
  deployedBy: User;
}
