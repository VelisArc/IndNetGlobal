import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { PipelineRun } from './pipeline-run.entity';

export enum PipelineStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
}

export enum PipelineType {
  TRAINING = 'training',
  INFERENCE = 'inference',
  DATA_PROCESSING = 'data_processing',
  FEATURE_ENGINEERING = 'feature_engineering',
  MODEL_EVALUATION = 'model_evaluation',
  MODEL_DEPLOYMENT = 'model_deployment',
  END_TO_END = 'end_to_end',
  CUSTOM = 'custom',
}

export enum PipelineTrigger {
  MANUAL = 'manual',
  SCHEDULE = 'schedule',
  EVENT = 'event',
  WEBHOOK = 'webhook',
  API = 'api',
  DEPENDENCY = 'dependency',
}

@Entity('ml_pipelines')
@Index(['organizationId', 'status'])
@Index(['name', 'version'])
@Index(['triggerType'])
export class Pipeline {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('varchar', { length: 50 })
  version: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: PipelineType, default: PipelineType.TRAINING })
  type: PipelineType;

  @Column({ type: 'enum', enum: PipelineStatus, default: PipelineStatus.DRAFT })
  status: PipelineStatus;

  @Column({ type: 'enum', enum: PipelineTrigger, default: PipelineTrigger.MANUAL })
  triggerType: PipelineTrigger;

  @Column('jsonb', { nullable: true })
  triggerConfig: TriggerConfig;

  @Column('jsonb')
  dag: PipelineDAG;

  @Column('jsonb', { nullable: true })
  parameters: PipelineParameter[];

  @Column('jsonb', { nullable: true })
  defaultParameters: Record<string, any>;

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
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => PipelineRun, run => run.pipeline)
  runs: PipelineRun[];
}

export interface TriggerConfig {
  cron?: string;
  eventTypes?: string[];
  webhookUrl?: string;
  webhookSecret?: string;
  dependencies?: string[];
  conditions?: TriggerCondition[];
}

export interface TriggerCondition {
  type: 'metric' | 'time' | 'data' | 'model' | 'custom';
  metric?: string;
  operator?: 'greater_than' | 'less_than' | 'equal' | 'not_equal';
  threshold?: number;
  expression?: string;
}

export interface PipelineDAG {
  nodes: PipelineNode[];
  edges: PipelineEdge[];
  entryPoints: string[];
  exitPoints: string[];
}

export interface PipelineNode {
  id: string;
  name: string;
  type: 'task' | 'subpipeline' | 'conditional' | 'parallel' | 'loop' | 'custom';
  component: ComponentSpec;
  inputs: NodeInput[];
  outputs: NodeOutput[];
  position: { x: number; y: number };
  retryPolicy?: RetryPolicy;
  timeout?: number;
  resources?: ResourceRequirements;
  condition?: string;
  loopConfig?: LoopConfig;
}

export interface NodeInput {
  name: string;
  type: string;
  required?: boolean;
  defaultValue?: unknown;
}

export interface NodeOutput {
  name: string;
  type: string;
}

export interface ComponentSpec {
  type: 'builtin' | 'custom' | 'container' | 'function' | 'model' | 'data';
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

export interface PipelineEdge {
  id: string;
  source: string;
  target: string;
  sourceOutput: string;
  targetInput: string;
  condition?: string;
  transformation?: TransformationConfig;
}

export interface TransformationConfig {
  type: 'cast' | 'map' | 'filter' | 'aggregate' | 'join' | 'split' | 'custom';
  function?: string;
  parameters?: Record<string, any>;
}

export interface PipelineParameter {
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
  multiplier?: number;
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

export interface LoopConfig {
  iterator: string;
  collection: string;
  maxIterations: number;
  parallelism: number;
  breakCondition?: string;
}

export interface ComputeResources {
  cpu: string;
  memory: string;
  gpu?: string;
  disk: string;
}
