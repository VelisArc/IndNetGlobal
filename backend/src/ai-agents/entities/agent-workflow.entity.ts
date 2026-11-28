import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Agent } from './agent.entity';
import { AgentWorkflowStep } from './agent-workflow-step.entity';

export enum WorkflowStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  ARCHIVED = 'archived',
}

export enum WorkflowTrigger {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  EVENT = 'event',
  WEBHOOK = 'webhook',
  API = 'api',
  AGENT = 'agent',
  CONDITION = 'condition',
  TIME = 'time',
  CUSTOM = 'custom',
}

export enum WorkflowNodeType {
  TASK = 'task',
  SUBWORKFLOW = 'subworkflow',
  CONDITIONAL = 'conditional',
  PARALLEL = 'parallel',
  LOOP = 'loop',
  HUMAN = 'human',
  AGENT = 'agent',
  CUSTOM = 'custom',
}

@Entity('agent_workflows')
@Index(['organizationId', 'status'])
@Index(['coordinatorAgentId'])
@Index(['trigger'])
export class AgentWorkflow {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid', { nullable: true })
  coordinatorAgentId: string;

  @ManyToOne(() => Agent, agent => agent.coordinatedWorkflows)
  @JoinColumn({ name: 'coordinatorAgentId' })
  coordinatorAgent: Agent;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: WorkflowStatus, default: WorkflowStatus.DRAFT })
  status: WorkflowStatus;

  @Column({ type: 'enum', enum: WorkflowTrigger })
  trigger: WorkflowTrigger;

  @Column('jsonb', { nullable: true })
  triggerConfig: TriggerConfig;

  @Column('jsonb')
  dag: WorkflowDAG;

  @Column('jsonb', { nullable: true })
  parameters: WorkflowParameter[];

  @Column('jsonb', { nullable: true })
  defaultParameters: Record<string, any>;

  @Column('jsonb', { nullable: true })
  variables: Record<string, any>;

  @Column('jsonb', { nullable: true })
  resources: ResourceRequirements;

  @Column('jsonb', { nullable: true })
  environment: EnvironmentConfig;

  @Column('jsonb', { nullable: true })
  notifications: NotificationConfig;

  @Column('jsonb', { nullable: true })
  retryPolicy: RetryPolicy;

  @Column('jsonb', { nullable: true })
  timeoutConfig: TimeoutConfig;

  @Column('jsonb', { nullable: true })
  compensation: CompensationConfig;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('timestamp', { nullable: true })
  startedAt: Date;

  @Column('timestamp', { nullable: true })
  completedAt: Date;

  @Column('bigint', { nullable: true })
  durationMs: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => AgentWorkflowStep, step => step.workflow)
  steps: AgentWorkflowStep[];
}

export interface TriggerConfig {
  cron?: string;
  eventTypes?: string[];
  webhookUrl?: string;
  webhookSecret?: string;
  dependencies?: string[];
  conditions?: TriggerCondition[];
  debounce?: string;
  maxConcurrency: number;
}

export interface TriggerCondition {
  type: 'metric' | 'time' | 'data' | 'model' | 'custom';
  metric?: string;
  operator?: 'greater_than' | 'less_than' | 'equal' | 'not_equal' | 'rate_of_change';
  threshold?: number;
  expression?: string;
  window?: string;
}

export interface WorkflowDAG {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  entryPoints: string[];
  exitPoints: string[];
}

export interface WorkflowNode {
  id: string;
  name: string;
  type: 'task' | 'subworkflow' | 'conditional' | 'parallel' | 'loop' | 'human' | 'agent' | 'custom';
  agentId?: string;
  agentConfig?: AgentNodeConfig;
  component: ComponentSpec;
  inputs: NodeInput[];
  outputs: NodeOutput[];
  position: { x: number; y: number };
  retryPolicy?: RetryPolicy;
  timeout?: number;
  resources?: ResourceRequirements;
  condition?: string;
  loopConfig?: LoopConfig;
  compensation?: CompensationStep;
}

export interface AgentNodeConfig {
  agentId: string;
  agentVersion?: string;
  parameters: Record<string, any>;
  memoryConfig?: any;
  tools?: string[];
  delegation?: DelegationConfig;
}

export interface DelegationConfig {
  mode: 'full' | 'partial' | 'supervised';
  allowedActions: string[];
  requiredApprovals: string[];
  timeout: number;
}

export interface ComponentSpec {
  type: 'builtin' | 'custom' | 'container' | 'function' | 'model' | 'data' | 'agent';
  name: string;
  version: string;
  image?: string;
  command?: string[];
  args?: string[];
  env?: Record<string, string>;
  config?: Record<string, any>;
  gitRepo?: string;
  gitPath?: string;
  gitRef?: string;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceOutput: string;
  targetInput: string;
  condition?: string;
  transformation?: TransformationConfig;
  type: 'data' | 'control' | 'event' | 'stream';
}

export interface TransformationConfig {
  type: 'cast' | 'map' | 'filter' | 'aggregate' | 'join' | 'split' | 'custom';
  function?: string;
  parameters?: Record<string, any>;
}

export interface NodeInput {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'file' | 'stream' | 'any';
  required: boolean;
  default?: any;
  validation?: InputValidation;
  source: 'parameter' | 'variable' | 'edge' | 'constant' | 'context';
  sourceRef?: string;
}

export interface InputValidation {
  type: 'string' | 'number' | 'boolean' | 'enum' | 'regex' | 'custom';
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  enum?: any[];
  customValidator?: string;
}

export interface NodeOutput {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'file' | 'stream' | 'any';
  description: string;
  schema?: any;
}

export interface ResourceRequirements {
  cpu: string;
  memory: string;
  gpu?: string;
  gpuType?: string;
  disk: string;
  replicas: number;
  maxParallelism: number;
}

export interface EnvironmentConfig {
  variables: Record<string, string>;
  secrets: string[];
  configMaps: string[];
  volumes: VolumeConfig[];
  serviceAccounts: string[];
}

export interface VolumeConfig {
  name: string;
  type: 'emptydir' | 'hostpath' | 'pvc' | 'configmap' | 'secret' | 'nfs' | 'gcs' | 's3';
  config: Record<string, any>;
  mountPath: string;
  readOnly: boolean;
}

export interface NotificationConfig {
  onSuccess: NotificationTarget[];
  onFailure: NotificationTarget[];
  onStart: NotificationTarget[];
  onRetry: NotificationTarget[];
  onTimeout: NotificationTarget[];
  onCompensation: NotificationTarget[];
}

export interface NotificationTarget {
  channel: 'email' | 'slack' | 'teams' | 'webhook' | 'pagerduty' | 'sms' | 'custom';
  recipients: string[];
  template?: string;
  conditions?: string[];
}

export interface RetryPolicy {
  maxRetries: number;
  backoff: BackoffConfig;
  retryConditions: RetryCondition[];
  exponentialBackoff: boolean;
  maxBackoffSeconds: number;
}

export interface BackoffConfig {
  type: 'fixed' | 'exponential' | 'linear' | 'custom';
  initialSeconds: number;
  multiplier: number;
  maxSeconds: number;
  jitter: boolean;
}

export interface RetryCondition {
  type: 'error_type' | 'exit_code' | 'timeout' | 'resource' | 'custom';
  pattern?: string;
  codes?: number[];
  customExpression?: string;
}

export interface TimeoutConfig {
  defaultTimeoutSeconds: number;
  maxTimeoutSeconds: number;
  perNodeTimeouts: Record<string, number>;
  hardTimeout: boolean;
}

export interface CompensationConfig {
  enabled: boolean;
  strategy: 'backward' | 'forward' | 'custom';
  steps: CompensationStep[];
  timeout: string;
  onFailure: 'retry' | 'escalate' | 'abort' | 'manual';
}

export interface CompensationStep {
  nodeId: string;
  action: 'reverse' | 'compensate' | 'retry' | 'skip' | 'custom';
  handler: string;
  timeout: number;
  order: number;
}

export interface LoopConfig {
  iterator: string;
  collection: string;
  maxIterations: number;
  parallelism: number;
  breakCondition?: string;
  continueCondition?: string;
}

export interface WorkflowParameter {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'json' | 'array' | 'file' | 'dataset' | 'model';
  description?: string;
  required: boolean;
  default?: any;
  validation?: ParameterValidation;
  ui?: ParameterUI;
}

export interface ParameterValidation {
  type: 'string' | 'number' | 'boolean' | 'enum' | 'regex' | 'custom';
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  enum?: any[];
  customValidator?: string;
}

export interface ParameterUI {
  widget: 'input' | 'select' | 'multiselect' | 'textarea' | 'file' | 'date' | 'slider' | 'toggle' | 'custom';
  placeholder?: string;
  helpText?: string;
  options?: { label: string; value: any }[];
}

// Compatibility alias for the legacy workflow service.
export const AgentWorkflowEntity = AgentWorkflow;
export type AgentWorkflowEntity = any;
