import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { AgentWorkflow } from './agent-workflow.entity';

export enum WorkflowStepStatus {
  PENDING = 'pending',
  WAITING = 'waiting',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  CANCELLED = 'cancelled',
  COMPENSATING = 'compensating',
  COMPENSATED = 'compensated',
  RETRYING = 'retrying',
}

export enum StepExecutionMode {
  SEQUENTIAL = 'sequential',
  PARALLEL = 'parallel',
  CONDITIONAL = 'conditional',
  LOOP = 'loop',
  HUMAN_IN_LOOP = 'human_in_loop',
}

@Entity('agent_workflow_steps')
@Index(['workflowId', 'status'])
@Index(['stepId'])
@Index(['assignedAgentId'])
export class AgentWorkflowStep {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  workflowId: string;

  @ManyToOne(() => AgentWorkflow, workflow => workflow.steps)
  @JoinColumn({ name: 'workflowId' })
  workflow: AgentWorkflow;

  @Column('varchar', { length: 100 })
  stepId: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: WorkflowStepStatus, default: WorkflowStepStatus.PENDING })
  status: WorkflowStepStatus;

  @Column({ type: 'enum', enum: StepExecutionMode, default: StepExecutionMode.SEQUENTIAL })
  executionMode: StepExecutionMode;

  @Column('jsonb')
  node: WorkflowNode;

  @Column('jsonb', { nullable: true })
  input: Record<string, any>;

  @Column('jsonb', { nullable: true })
  output: Record<string, any>;

  @Column('jsonb', { nullable: true })
  context: Record<string, any>;

  @Column('jsonb', { nullable: true })
  result: StepResult;

  @Column('jsonb', { nullable: true })
  execution: ExecutionInfo;

  @Column('jsonb', { nullable: true })
  compensation: CompensationInfo;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('timestamp', { nullable: true })
  startedAt: Date;

  @Column('timestamp', { nullable: true })
  completedAt: Date;

  @Column('bigint', { nullable: true })
  durationMs: string;

  @Column('int', { default: 0 })
  retryCount: number;

  @Column('uuid', { nullable: true })
  assignedAgentId: string;

  @Column('uuid', { nullable: true })
  humanAssigneeId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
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

export interface NodeInput {
  name: string;
  source: 'edge' | 'parameter' | 'constant';
  sourceRef?: string;
  default?: any;
}

export interface NodeOutput {
  name: string;
  description?: string;
  type?: string;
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

export interface LoopConfig {
  iterator: string;
  collection: string;
  maxIterations: number;
  parallelism: number;
  breakCondition?: string;
  continueCondition?: string;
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

export interface ResourceRequirements {
  cpu: string;
  memory: string;
  gpu?: string;
  gpuType?: string;
  disk: string;
  replicas: number;
  maxParallelism: number;
}

export interface StepResult {
  success: boolean;
  data?: any;
  error?: StepError;
  artifacts: StepArtifact[];
  metrics: StepMetrics;
  sideEffects: SideEffect[];
  checkpoints: Checkpoint[];
}

export interface StepError {
  code: string;
  message: string;
  details?: any;
  recoverable: boolean;
  retryable: boolean;
  suggestedAction?: string;
  stackTrace?: string;
}

export interface StepArtifact {
  name: string;
  type: 'file' | 'data' | 'model' | 'report' | 'log' | 'image' | 'video' | 'audio' | 'code' | 'document' | 'custom';
  path: string;
  size: number;
  hash: string;
  mimeType: string;
  metadata?: Record<string, any>;
}

export interface StepMetrics {
  durationMs: number;
  cpuSeconds: number;
  memoryBytes: number;
  networkBytes: number;
  diskBytes: number;
  tokensUsed: number;
  cost: number;
  customMetrics: Record<string, number>;
}

export interface SideEffect {
  type: 'state_change' | 'external_call' | 'data_write' | 'notification' | 'workflow_trigger' | 'custom';
  description: string;
  target: string;
  parameters: Record<string, any>;
  reversible: boolean;
  rollbackAction?: string;
}

export interface Checkpoint {
  id: string;
  name: string;
  timestamp: Date;
  state: Record<string, any>;
  hash: string;
}

export interface ExecutionInfo {
  executor: string;
  executorVersion: string;
  environment: Record<string, string>;
  resources: ResourceUsage;
  logs: LogEntry[];
  traces: TraceEntry[];
}

export interface ResourceUsage {
  cpuSeconds: number;
  memoryBytes: number;
  gpuSeconds: number;
  networkBytesIn: number;
  networkBytesOut: number;
  diskBytesRead: number;
  diskBytesWritten: number;
}

export interface LogEntry {
  timestamp: Date;
  level: 'debug' | 'info' | 'warn' | 'error' | 'fatal';
  message: string;
  context?: Record<string, any>;
  source: string;
}

export interface TraceEntry {
  spanId: string;
  parentSpanId?: string;
  operation: string;
  startTime: Date;
  endTime: Date;
  tags: Record<string, string>;
  logs: LogEntry[];
  status: 'ok' | 'error' | 'timeout';
}

export interface CompensationInfo {
  executed: boolean;
  executedAt?: Date;
  compensationSteps: CompensationStep[];
  status: 'pending' | 'running' | 'completed' | 'failed';
  error?: string;
}

export interface CompensationStep {
  stepId: string;
  action: 'reverse' | 'compensate' | 'retry' | 'skip' | 'custom';
  handler: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  executedAt?: Date;
  result?: any;
  error?: string;
}
