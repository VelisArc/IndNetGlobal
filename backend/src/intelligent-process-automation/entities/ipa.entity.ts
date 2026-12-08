import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ProcessType {
  RPA = 'rpa',
  BPM = 'bpm',
  AI_AUGMENTED = 'ai_augmented',
  HYBRID = 'hybrid',
  EVENT_DRIVEN = 'event_driven',
  SCHEDULED = 'scheduled',
  API_ORCHESTRATION = 'api_orchestration',
  HUMAN_IN_LOOP = 'human_in_loop',
}

export enum ProcessStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum ExecutionStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  WAITING = 'waiting',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  COMPENSATING = 'compensating',
  COMPENSATED = 'compensated',
}

export enum TaskType {
  AUTOMATED = 'automated',
  MANUAL = 'manual',
  DECISION = 'decision',
  SCRIPT = 'script',
  API_CALL = 'api_call',
  RPA_BOT = 'rpa_bot',
  AI_MODEL = 'ai_model',
  NOTIFICATION = 'notification',
  APPROVAL = 'approval',
  FORM = 'form',
  SUBPROCESS = 'subprocess',
  TIMER = 'timer',
  EVENT = 'event',
  COMPENSATION = 'compensation',
}

export enum TaskStatus {
  PENDING = 'pending',
  ASSIGNED = 'assigned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  ESCALATED = 'escalated',
  EXPIRED = 'expired',
}

export enum BotType {
  ATTENDED = 'attended',
  UNATTENDED = 'unattended',
  HYBRID = 'hybrid',
  AI_ASSISTED = 'ai_assisted',
}

export enum BotStatus {
  IDLE = 'idle',
  BUSY = 'busy',
  OFFLINE = 'offline',
  MAINTENANCE = 'maintenance',
  ERROR = 'error',
}

export enum ProcessTriggerType {
  MANUAL = 'manual',
  SCHEDULE = 'schedule',
  EVENT = 'event',
  API = 'api',
  WEBHOOK = 'webhook',
  MESSAGE = 'message',
  FILE = 'file',
  EMAIL = 'email',
  DATABASE = 'database',
  UI_ACTION = 'ui_action',
}

@Entity('ipa_processes')
@Index(['organizationId', 'type', 'status'])
@Index(['organizationId', 'ownerId'])
@Index(['organizationId', 'category'])
export class IpaProcessEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'display_name', length: 255, nullable: true })
  displayName: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'type', type: 'simple-enum', enum: ProcessType })
  type: ProcessType;

  @Column({ name: 'category', length: 100, nullable: true })
  category: string;

  @Column({ name: 'status', type: 'simple-enum', enum: ProcessStatus, default: ProcessStatus.DRAFT })
  status: ProcessStatus;

  @Column({ name: 'version', type: 'int', default: 1 })
  version: number;

  @Column({ name: 'bpmn_xml', type: 'text', nullable: true })
  bpmnXml: string;

  @Column({ name: 'flow_definition', type: 'simple-json' })
  flowDefinition: {
    nodes: Array<{
      id: string;
      type: TaskType;
      name: string;
      config: Record<string, any>;
      position: { x: number; y: number };
      retryPolicy?: {
        maxRetries: number;
        backoffSeconds: number;
        retryOn: string[];
      };
      timeoutSeconds?: number;
      compensationNodeId?: string;
    }>;
    edges: Array<{
      id: string;
      source: string;
      target: string;
      condition?: string;
      label?: string;
    }>;
    variables: Record<string, any>;
    startEvents: string[];
    endEvents: string[];
  };

  @Column({ name: 'trigger_config', type: 'simple-json', nullable: true })
  triggerConfig: {
    type: ProcessTriggerType;
    scheduleCron?: string;
    eventFilters?: Record<string, any>;
    apiEndpoint?: string;
    webhookPath?: string;
    messageQueue?: string;
    filePattern?: string;
    emailConfig?: Record<string, any>;
    databaseConfig?: Record<string, any>;
  };

  @Column({ name: 'input_schema', type: 'simple-json', nullable: true })
  inputSchema: Record<string, any>;

  @Column({ name: 'output_schema', type: 'simple-json', nullable: true })
  outputSchema: Record<string, any>;

  @Column({ name: 'sla_config', type: 'simple-json', nullable: true })
  slaConfig: {
    maxExecutionTimeMinutes: number;
    warningThresholdPercent: number;
    businessHoursOnly: boolean;
    timezone: string;
  };

  @Column({ name: 'execution_config', type: 'simple-json', nullable: true })
  executionConfig: {
    maxParallelExecutions: number;
    maxParallelTasks: number;
    defaultRetryPolicy: {
      maxRetries: number;
      backoffSeconds: number;
    };
    checkpointEnabled: boolean;
    checkpointInterval: number;
    compensationEnabled: boolean;
    distributedExecution: boolean;
  };

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ name: 'steward_ids', type: 'simple-json', default: '[]' })
  stewardIds: string[];

  @Column({ name: 'documentation', type: 'text', nullable: true })
  documentation: string;

  @Column({ name: 'documentation_url', type: 'text', nullable: true })
  documentationUrl: string;

  @Column({ name: 'execution_count', type: 'int', default: 0 })
  executionCount: number;

  @Column({ name: 'success_count', type: 'int', default: 0 })
  successCount: number;

  @Column({ name: 'failure_count', type: 'int', default: 0 })
  failureCount: number;

  @Column({ name: 'avg_execution_time_seconds', type: 'int', default: 0 })
  avgExecutionTimeSeconds: number;

  @Column({ name: 'last_executed_at', type: 'timestamp', nullable: true })
  lastExecutedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'published_at', type: 'timestamp', nullable: true })
  publishedAt: Date;

  @Column({ name: 'published_by', type: 'uuid', nullable: true })
  publishedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'published_by' })
  publisher: User;
}

@Entity('ipa_process_executions')
@Index(['organizationId', 'processId', 'status'])
@Index(['organizationId', 'status', 'createdAt'])
@Index(['correlationId'])
@Index(['parentExecutionId'])
export class IpaProcessExecutionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'process_id', type: 'uuid' })
  processId: string;

  @ManyToOne(() => IpaProcessEntity)
  @JoinColumn({ name: 'process_id' })
  process: IpaProcessEntity;

  @Column({ name: 'status', type: 'simple-enum', enum: ExecutionStatus, default: ExecutionStatus.PENDING })
  status: ExecutionStatus;

  @Column({ name: 'correlation_id', length: 255, nullable: true })
  correlationId: string;

  @Column({ name: 'parent_execution_id', type: 'uuid', nullable: true })
  parentExecutionId: string;

  @ManyToOne(() => IpaProcessExecutionEntity, { nullable: true })
  @JoinColumn({ name: 'parent_execution_id' })
  parentExecution: IpaProcessExecutionEntity;

  @Column({ name: 'trigger_type', type: 'simple-enum', enum: ProcessTriggerType })
  triggerType: ProcessTriggerType;

  @Column({ name: 'trigger_data', type: 'simple-json' })
  triggerData: Record<string, any>;

  @Column({ name: 'input_variables', type: 'simple-json' })
  inputVariables: Record<string, any>;

  @Column({ name: 'output_variables', type: 'simple-json', nullable: true })
  outputVariables: Record<string, any>;

  @Column({ name: 'current_node_id', length: 255, nullable: true })
  currentNodeId: string;

  @Column({ name: 'completed_nodes', type: 'simple-json', default: '[]' })
  completedNodes: string[];

  @Column({ name: 'failed_nodes', type: 'simple-json', default: '[]' })
  failedNodes: string[];

  @Column({ name: 'compensation_stack', type: 'simple-json', default: '[]' })
  compensationStack: Array<{
    nodeId: string;
    compensationNodeId: string;
    variables: Record<string, any>;
    executedAt: Date;
  }>;

  @Column({ name: 'checkpoint_data', type: 'simple-json', nullable: true })
  checkpointData: Record<string, any>;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'error_node_id', length: 255, nullable: true })
  errorNodeId: string;

  @Column({ name: 'error_details', type: 'simple-json', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ name: 'duration_seconds', type: 'int', default: 0 })
  durationSeconds: number;

  @Column({ name: 'initiated_by', type: 'uuid', nullable: true })
  initiatedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'initiated_by' })
  initiator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ipa_tasks')
@Index(['organizationId', 'executionId', 'status'])
@Index(['organizationId', 'assigneeId', 'status'])
@Index(['executionId', 'nodeId'])
export class IpaTaskEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'execution_id', type: 'uuid' })
  executionId: string;

  @ManyToOne(() => IpaProcessExecutionEntity)
  @JoinColumn({ name: 'execution_id' })
  execution: IpaProcessExecutionEntity;

  @Column({ name: 'process_id', type: 'uuid' })
  processId: string;

  @ManyToOne(() => IpaProcessEntity)
  @JoinColumn({ name: 'process_id' })
  process: IpaProcessEntity;

  @Column({ name: 'node_id', length: 255 })
  nodeId: string;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'type', type: 'simple-enum', enum: TaskType })
  type: TaskType;

  @Column({ name: 'status', type: 'simple-enum', enum: TaskStatus, default: TaskStatus.PENDING })
  status: TaskStatus;

  @Column({ name: 'config', type: 'simple-json' })
  config: Record<string, any>;

  @Column({ name: 'input_data', type: 'simple-json' })
  inputData: Record<string, any>;

  @Column({ name: 'output_data', type: 'simple-json', nullable: true })
  outputData: Record<string, any>;

  @Column({ name: 'assigned_to', type: 'uuid', nullable: true })
  assignedTo: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ name: 'assignee_group', length: 255, nullable: true })
  assigneeGroup: string;

  @Column({ name: 'priority', type: 'int', default: 0 })
  priority: number;

  @Column({ name: 'due_at', type: 'timestamp', nullable: true })
  dueAt: Date;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ name: 'duration_seconds', type: 'int', default: 0 })
  durationSeconds: number;

  @Column({ name: 'retry_count', type: 'int', default: 0 })
  retryCount: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'error_details', type: 'simple-json', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ name: 'form_data', type: 'simple-json', nullable: true })
  formData: Record<string, any>;

  @Column({ name: 'approval_result', type: 'simple-json', nullable: true })
  approvalResult: {
    approved: boolean;
    approver: string;
    comments: string;
    approvedAt: Date;
  };

  @Column({ name: 'bot_id', type: 'uuid', nullable: true })
  botId: string;

  @ManyToOne(() => IpaBotEntity, { nullable: true })
  @JoinColumn({ name: 'bot_id' })
  bot: IpaBotEntity;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ipa_bots')
@Index(['organizationId', 'type', 'status'])
@Index(['organizationId', 'name'])
export class IpaBotEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'display_name', length: 255, nullable: true })
  displayName: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'type', type: 'simple-enum', enum: BotType })
  type: BotType;

  @Column({ name: 'status', type: 'simple-enum', enum: BotStatus, default: BotStatus.IDLE })
  status: BotStatus;

  @Column({ name: 'runtime_config', type: 'simple-json' })
  runtimeConfig: {
    platform: 'uipath' | 'automation_anywhere' | 'blue_prism' | 'power_automate' | 'custom' | 'playwright' | 'selenium' | 'puppeteer';
    version: string;
    executablePath?: string;
    workingDirectory?: string;
    environmentVariables?: Record<string, string>;
    capabilities: string[];
    maxConcurrentTasks: number;
    idleTimeoutMinutes: number;
  };

  @Column({ name: 'credential_config', type: 'simple-json', nullable: true })
  credentialConfig: {
    type: 'vault' | 'env' | 'config' | 'key_vault' | 'secrets_manager';
    reference: string;
  };

  @Column({ name: 'current_execution_id', type: 'uuid', nullable: true })
  currentExecutionId: string;

  @Column({ name: 'current_task_id', type: 'uuid', nullable: true })
  currentTaskId: string;

  @Column({ name: 'last_heartbeat_at', type: 'timestamp', nullable: true })
  lastHeartbeatAt: Date;

  @Column({ name: 'total_executions', type: 'int', default: 0 })
  totalExecutions: number;

  @Column({ name: 'successful_executions', type: 'int', default: 0 })
  successfulExecutions: number;

  @Column({ name: 'failed_executions', type: 'int', default: 0 })
  failedExecutions: number;

  @Column({ name: 'avg_execution_time_seconds', type: 'int', default: 0 })
  avgExecutionTimeSeconds: number;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ipa_process_templates')
@Index(['organizationId', 'category'])
@Index(['is_system', 'is_public'])
export class IpaProcessTemplateEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'display_name', length: 255, nullable: true })
  displayName: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'category', length: 100 })
  category: string;

  @Column({ name: 'type', type: 'simple-enum', enum: ProcessType })
  type: ProcessType;

  @Column({ name: 'flow_definition', type: 'simple-json' })
  flowDefinition: Record<string, any>;

  @Column({ name: 'input_schema', type: 'simple-json', nullable: true })
  inputSchema: Record<string, any>;

  @Column({ name: 'output_schema', type: 'simple-json', nullable: true })
  outputSchema: Record<string, any>;

  @Column({ name: 'parameters', type: 'simple-json', default: '[]' })
  parameters: Array<{
    name: string;
    type: string;
    required: boolean;
    defaultValue?: any;
    description: string;
    validation?: Record<string, any>;
  }>;

  @Column({ name: 'estimated_roi', type: 'simple-json', nullable: true })
  estimatedRoi: {
    timeSavingsHoursPerMonth: number;
    costSavingsUsdPerMonth: number;
    errorReductionPercent: number;
    productivityGainPercent: number;
  };

  @Column({ name: 'prerequisites', type: 'simple-json', default: '[]' })
  prerequisites: string[];

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'is_system', type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ name: 'is_public', type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ name: 'rating', type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ name: 'usage_count', type: 'int', default: 0 })
  usageCount: number;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'published_at', type: 'timestamp', nullable: true })
  publishedAt: Date;
}

@Entity('ipa_analytics')
@Index(['organizationId', 'processId', 'date'])
@Index(['organizationId', 'metricName', 'date'])
export class IpaAnalyticsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'process_id', type: 'uuid', nullable: true })
  processId: string;

  @ManyToOne(() => IpaProcessEntity, { nullable: true })
  @JoinColumn({ name: 'process_id' })
  process: IpaProcessEntity;

  @Column({ name: 'metric_name', length: 100 })
  metricName: string;

  @Column({ name: 'metric_value', type: 'decimal', precision: 15, scale: 4 })
  metricValue: number;

  @Column({ name: 'dimensions', type: 'simple-json', default: '{}' })
  dimensions: Record<string, any>;

  @Column({ name: 'date', type: 'date' })
  date: Date;

  @Column({ name: 'period', length: 20, default: 'day' })
  period: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

export const IpaEntities = [
  IpaProcessEntity,
  IpaProcessExecutionEntity,
  IpaTaskEntity,
  IpaBotEntity,
  IpaProcessTemplateEntity,
  IpaAnalyticsEntity,
];