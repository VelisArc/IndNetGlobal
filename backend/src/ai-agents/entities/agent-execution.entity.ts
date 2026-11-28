import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Agent } from './agent.entity';
import { AgentStep } from './agent-step.entity';

export enum AgentExecutionStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
  PARTIAL = 'partial',
  RETRYING = 'retrying',
}

export enum ExecutionTrigger {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  EVENT = 'event',
  WEBHOOK = 'webhook',
  API = 'api',
  AGENT = 'agent',
  WORKFLOW = 'workflow',
  TRIGGER = 'trigger',
  RETRY = 'retry',
  RECOVERY = 'recovery',
}

@Entity('agent_executions')
@Index(['agentId', 'status'])
@Index(['executionId'])
@Index(['triggeredBy'])
@Index(['startedAt'])
export class AgentExecution {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  agentId: string;

  @ManyToOne(() => Agent, agent => agent.executions)
  @JoinColumn({ name: 'agentId' })
  agent: Agent;

  @Column('varchar', { length: 100 })
  executionId: string;

  @Column({ type: 'enum', enum: AgentExecutionStatus, default: AgentExecutionStatus.PENDING })
  status: AgentExecutionStatus;

  @Column({ type: 'enum', enum: ExecutionTrigger })
  trigger: ExecutionTrigger;

  @Column('jsonb', { nullable: true })
  input: Record<string, any>;

  @Column('jsonb', { nullable: true })
  output: Record<string, any>;

  @Column('jsonb', { nullable: true })
  context: Record<string, any>;

  @Column('jsonb', { nullable: true })
  parameters: Record<string, any>;

  @Column('jsonb', { nullable: true })
  steps: ExecutionStep[];

  @Column('jsonb', { nullable: true })
  artifacts: ExecutionArtifact[];

  @Column('jsonb', { nullable: true })
  metrics: ExecutionMetrics;

  @Column('jsonb', { nullable: true })
  resourceUsage: ResourceUsage;

  @Column('jsonb', { nullable: true })
  costAnalysis: CostAnalysis;

  @Column('timestamp', { nullable: true })
  queuedAt: Date;

  @Column('timestamp', { nullable: true })
  startedAt: Date;

  @Column('timestamp', { nullable: true })
  completedAt: Date;

  @Column('bigint', { nullable: true })
  durationMs: string;

  @Column('text', { nullable: true })
  error: string;

  @Column('jsonb', { nullable: true })
  errorDetails: ErrorDetails;

  @Column('int', { default: 0 })
  retryCount: number;

  @Column('uuid', { nullable: true })
  parentExecutionId: string;

  @Column('uuid', { nullable: true })
  triggeredBy: string;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => AgentStep, step => step.execution)
  stepsDetail: AgentStep[];
}

export interface ExecutionStep {
  stepId: string;
  stepName: string;
  type: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | 'cancelled' | 'rolled_back';
  startedAt?: Date;
  completedAt?: Date;
  durationMs?: number;
  retryCount: number;
  input?: Record<string, any>;
  output?: Record<string, any>;
  error?: string;
  toolUsed?: string;
  toolInput?: Record<string, any>;
  toolOutput?: Record<string, any>;
  tokensUsed?: number;
  cost?: number;
}

export interface ExecutionArtifact {
  name: string;
  type: 'file' | 'data' | 'model' | 'report' | 'log' | 'image' | 'video' | 'audio' | 'code' | 'document' | 'custom';
  path: string;
  size: number;
  hash: string;
  mimeType: string;
  metadata?: Record<string, any>;
  createdAt: Date;
  expiresAt?: Date;
}

export interface ExecutionMetrics {
  totalSteps: number;
  completedSteps: number;
  failedSteps: number;
  skippedSteps: number;
  totalTokens: number;
  totalCost: number;
  avgStepDurationMs: number;
  maxStepDurationMs: number;
  tokensPerSecond: number;
  stepsPerSecond: number;
  successRate: number;
  tokenEfficiency: number;
}

export interface ResourceUsage {
  cpuSeconds: number;
  memoryBytes: number;
  gpuSeconds: number;
  networkBytesIn: number;
  networkBytesOut: number;
  diskBytesRead: number;
  diskBytesWritten: number;
  peakMemoryBytes: number;
  avgCpuPercent: number;
}

export interface CostAnalysis {
  computeCost: number;
  tokenCost: number;
  storageCost: number;
  networkCost: number;
  totalCost: number;
  currency: string;
  breakdown: CostBreakdown[];
}

export interface CostBreakdown {
  resource: string;
  quantity: number;
  unit: string;
  unitCost: number;
  totalCost: number;
}

export interface ErrorDetails {
  code: string;
  message: string;
  stackTrace?: string;
  stepId?: string;
  recoverable: boolean;
  suggestedActions: string[];
  relatedErrors: string[];
}

export interface RetryConfig {
  maxRetries: number;
  backoff: BackoffConfig;
  retryableErrors: string[];
  nonRetryableErrors: string[];
  maxTotalTimeMs: number;
}

export interface BackoffConfig {
  type: 'fixed' | 'exponential' | 'linear' | 'custom';
  initialMs: number;
  multiplier: number;
  maxMs: number;
  jitter: boolean;
}

// Compatibility aliases for the legacy agent services.
export const AgentExecutionEntity = AgentExecution;
export type AgentExecutionEntity = any;
export { AgentExecutionStatus as ExecutionStatus };
