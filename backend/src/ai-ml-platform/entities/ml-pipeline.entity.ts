import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum MLPipelineStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  PAUSED = 'paused',
  CANCELLED = 'cancelled',
  QUEUED = 'queued',
  VALIDATED = 'validated',
}

export enum MLPipelineType {
  TRAINING = 'training',
  INFERENCE = 'inference',
  PREPROCESSING = 'preprocessing',
  POSTPROCESSING = 'postprocessing',
  FEATURE_ENGINEERING = 'feature_engineering',
  EVALUATION = 'evaluation',
  DEPLOYMENT = 'deployment',
  CI_CD = 'ci_cd',
}

@Entity('ml_pipelines')
@Index(['organizationId', 'status'])
export class MLPipeline {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column()
  @Index()
  pipelineId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: MLPipelineType })
  pipelineType: MLPipelineType;

  @Column({ type: 'enum', enum: MLPipelineStatus, default: MLPipelineStatus.DRAFT })
  status: MLPipelineStatus;

  @Column({ type: 'jsonb' })
  definition: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dagDefinition?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  defaultParameters?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  parameterSchema?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  resources?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  schedulingConfig?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  notificationConfig?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  retryConfig?: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  modelId?: string;

  @Column({ type: 'boolean', default: false })
  isTemplate: boolean;

  @Column({ type: 'uuid', nullable: true })
  templateId?: string;

  @Column({ type: 'jsonb', nullable: true })
  tags?: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  triggers: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  config: Record<string, any>;

  @Column({ nullable: true })
  createdAt: Date;

  @Column({ nullable: true })
  updatedAt: Date;

  @Column({ nullable: true })
  createdById: string;
}

@Entity('ml_pipeline_runs')
@Index(['pipelineId', 'status'])
export class MLPipelineRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  pipelineId: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'int' })
  runNumber: number;

  @Column({ type: 'enum', enum: MLPipelineStatus })
  status: MLPipelineStatus;

  @Column({ type: 'jsonb' })
  parameters: Record<string, any>;

  @Column({ nullable: true })
  triggeredById: string;

  @Column({ nullable: true })
  triggerType: string;

  @Column({ nullable: true })
  queuedAt: Date;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ nullable: true })
  stoppedAt: Date;

  @Column({ nullable: true })
  stoppedById: string;

  @Column({ nullable: true })
  durationSeconds: number;

  @Column({ nullable: true })
  error: string;

  @Column({ type: 'simple-json', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ nullable: true })
  createdAt: Date;
}

@Entity('ml_pipeline_step_runs')
@Index(['runId', 'status'])
export class MLPipelineStepRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  runId: string;

  @Column({ type: 'uuid' })
  @Index()
  pipelineId: string;

  @Column()
  stepId: string;

  @Column()
  stepName: string;

  @Column({ default: 'pending' })
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

  @Column({ type: 'jsonb' })
  inputData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  outputData: Record<string, any>;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ nullable: true })
  durationSeconds: number;

  @Column({ nullable: true })
  errorDetails: string;
}

@Entity('ml_pipeline_schedules')
@Index(['pipelineId'])
export class MLPipelineSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  pipelineId: string;

  @Column()
  name: string;

  @Column({ type: 'jsonb' })
  config: Record<string, any>;

  @Column({ default: true })
  isActive: boolean;

  @Column({ nullable: true })
  lastRunAt: Date;

  @Column({ nullable: true })
  nextRunAt: Date;

  @Column({ nullable: true })
  createdAt: Date;

  @Column({ nullable: true })
  updatedAt: Date;
}