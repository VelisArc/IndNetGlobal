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
import { Experiment } from './experiment.entity';

export enum RunStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  SKIPPED = 'skipped',
}

export enum RunType {
  TRAINING = 'training',
  VALIDATION = 'validation',
  TEST = 'test',
  PREDICTION = 'prediction',
}

@Entity('ml_experiment_runs')
@Index(['experimentId', 'status'])
@Index(['status', 'startedAt'])
@Index(['runId'])
export class ExperimentRun {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  experimentId: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Experiment, exp => exp.runs)
  @JoinColumn({ name: 'experimentId' })
  experiment: Experiment;

  @Column('varchar', { length: 100 })
  runId: string;

  @Column('varchar', { length: 100 })
  name: string;

  @Column({ type: 'enum', enum: RunType, default: RunType.TRAINING })
  type: RunType;

  @Column({ type: 'enum', enum: RunStatus, default: RunStatus.PENDING })
  status: RunStatus;

  @Column('jsonb', { nullable: true })
  parameters: Record<string, any>;

  @Column('jsonb', { nullable: true })
  metrics: Record<string, number>;

  @Column('jsonb', { nullable: true })
  tags: Record<string, string>;

  @Column('jsonb', { nullable: true })
  artifacts: Artifact[];

  @Column('jsonb', { nullable: true })
  dataset: DatasetInfo;

  @Column('jsonb', { nullable: true })
  model: ModelInfo;

  @Column('jsonb', { nullable: true })
  environment: EnvironmentInfo;

  @Column('jsonb', { nullable: true })
  git: GitInfo;

  @Column('timestamp', { nullable: true })
  startedAt: Date;

  @Column('timestamp', { nullable: true })
  endedAt: Date;

  @Column('bigint', { nullable: true })
  durationMs: string;

  @Column('text', { nullable: true })
  error: string;

  @Column('uuid', { nullable: true })
  triggeredBy: string;

  @Column('jsonb', { nullable: true })
  logs: LogEntry[];

  @Column('int', { default: 0 })
  step: number;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface Artifact {
  name: string;
  type: 'model' | 'dataset' | 'plot' | 'metric' | 'log' | 'config' | 'other';
  path: string;
  size: number;
  hash: string;
  metadata?: Record<string, any>;
}

export interface DatasetInfo {
  name: string;
  version: string;
  size: number;
  rows: number;
  columns: number;
  hash: string;
  source: string;
  split?: { train: number; validation: number; test: number };
}

export interface ModelInfo {
  name: string;
  version: string;
  framework: string;
  algorithm: string;
  hyperparameters: Record<string, any>;
  modelSize: number;
  modelHash: string;
}

export interface EnvironmentInfo {
  pythonVersion: string;
  dependencies: Record<string, string>;
  dockerImage?: string;
  cudaVersion?: string;
  gpuType?: string;
}

export interface GitInfo {
  repo: string;
  commit: string;
  branch: string;
  tag?: string;
  dirty: boolean;
}

export interface LogEntry {
  timestamp: Date;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  step?: number;
  metrics?: Record<string, number>;
}
