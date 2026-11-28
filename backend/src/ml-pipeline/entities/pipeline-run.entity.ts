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
import { Pipeline } from './pipeline.entity';

export enum PipelineRunStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  SKIPPED = 'skipped',
  PARTIAL = 'partial',
}

export enum PipelineRunTrigger {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  EVENT = 'event',
  WEBHOOK = 'webhook',
  API = 'api',
  RETRY = 'retry',
  DEPENDENCY = 'dependency',
}

@Entity('ml_pipeline_runs')
@Index(['pipelineId', 'status'])
@Index(['runId'])
@Index(['triggeredBy'])
@Index(['startedAt'])
export class PipelineRun {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  pipelineId: string;

  @ManyToOne(() => Pipeline, p => p.runs)
  @JoinColumn({ name: 'pipelineId' })
  pipeline: Pipeline;

  @Column('varchar', { length: 100 })
  runId: string;

  @Column({ type: 'enum', enum: PipelineRunStatus, default: PipelineRunStatus.PENDING })
  status: PipelineRunStatus;

  @Column({ type: 'enum', enum: PipelineRunTrigger, default: PipelineRunTrigger.MANUAL })
  trigger: PipelineRunTrigger;

  @Column('jsonb', { nullable: true })
  parameters: Record<string, any>;

  @Column('jsonb', { nullable: true })
  resolvedParameters: Record<string, any>;

  @Column('jsonb', { nullable: true })
  artifacts: PipelineArtifact[];

  @Column('jsonb', { nullable: true })
  metrics: Record<string, number>;

  @Column('jsonb', { nullable: true })
  nodeStatuses: NodeStatus[];

  @Column('jsonb', { nullable: true })
  nodeOutputs: Record<string, any>;

  @Column('jsonb', { nullable: true })
  executionLog: ExecutionLogEntry[];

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
  failureDetails: FailureDetails;

  @Column('int', { default: 0 })
  retryCount: number;

  @Column('uuid', { nullable: true })
  parentRunId: string;

  @Column('uuid', { nullable: true })
  triggeredBy: string;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface PipelineArtifact {
  name: string;
  type: 'model' | 'dataset' | 'report' | 'log' | 'metric' | 'plot' | 'config' | 'other';
  path: string;
  size: number;
  hash: string;
  nodeId: string;
  metadata?: Record<string, any>;
}

export interface NodeStatus {
  nodeId: string;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | 'cancelled';
  startedAt?: Date;
  endedAt?: Date;
  durationMs?: number;
  retryCount: number;
  error?: string;
  outputs?: Record<string, any>;
  metrics?: Record<string, number>;
  resourceUsage?: NodeResourceUsage;
}

export interface NodeResourceUsage {
  cpuSeconds: number;
  memoryBytes: number;
  gpuSeconds?: number;
  networkBytes: number;
  diskBytes: number;
}

export interface ExecutionLogEntry {
  timestamp: Date;
  level: 'debug' | 'info' | 'warn' | 'error';
  nodeId: string;
  message: string;
  context?: Record<string, any>;
}

export interface ResourceUsage {
  totalCpuSeconds: number;
  totalMemoryBytes: number;
  totalGpuSeconds: number;
  peakMemoryBytes: number;
  networkBytesIn: number;
  networkBytesOut: number;
  diskBytesRead: number;
  diskBytesWritten: number;
  costEstimate: number;
}

export interface CostAnalysis {
  computeCost: number;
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

export interface FailureDetails {
  nodeId: string;
  errorType: string;
  errorMessage: string;
  stackTrace?: string;
  retryable: boolean;
  suggestedActions: string[];
}

export interface RetryConfig {
  maxRetries: number;
  backoffMultiplier: number;
  maxBackoffSeconds: number;
  retryableErrors: string[];
}