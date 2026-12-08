import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum MLExperimentStatus {
  CREATED = 'created',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  PAUSED = 'paused',
}

export enum MLExperimentType {
  HYPERPARAMETER_TUNING = 'hyperparameter_tuning',
  ARCHITECTURE_SEARCH = 'architecture_search',
  COMPARE_MODELS = 'compare_models',
  AB_TESTING = 'ab_testing',
  FEATURE_SELECTION = 'feature_selection',
  MODEL_COMPRESSION = 'model_compression',
  FAIRNESS_ANALYSIS = 'fairness_analysis',
  ADVERSARIAL_TESTING = 'adversarial_testing',
}

@Entity('ml_experiments')
@Index(['organizationId', 'status'])
export class MLExperiment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column()
  @Index()
  experimentId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: MLExperimentType })
  experimentType: MLExperimentType;

  @Column({ type: 'enum', enum: MLExperimentStatus, default: MLExperimentStatus.CREATED })
  status: MLExperimentStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  modelId: string;

  @Column({ type: 'jsonb' })
  searchSpace: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  fixedParameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  optimizationMetric: Record<string, any>;

  @Column({ type: 'int', nullable: true })
  maxTrials: number;

  @Column({ type: 'int', nullable: true })
  maxConcurrentTrials: number;

  @Column({ type: 'jsonb', nullable: true })
  algorithmConfig: Record<string, any>;

  @Column({ nullable: true })
  codeRepository: string;

  @Column({ nullable: true })
  codeCommitHash: string;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  startedById: string;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ type: 'int', nullable: true })
  durationSeconds: number;

  @Column({ nullable: true })
  pausedAt: Date;

  @Column({ nullable: true })
  resumedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  bestMetrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  bestHyperparameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  bestTrial: Record<string, any>;

  @Column({ type: 'int', nullable: true })
  totalTrials: number;

  @Column({ type: 'int', nullable: true })
  currentTrial: number;

  @Column({ type: 'text', nullable: true })
  error: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ nullable: true })
  createdById: string;
}

@Entity('ml_experiment_trials')
@Index(['experimentId', 'status'])
export class MLExperimentTrial {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  experimentId: string;

  @Column({ type: 'int' })
  trialNumber: number;

  @Column({ type: 'jsonb' })
  hyperparameters: Record<string, any>;

  @Column({ type: 'jsonb' })
  metrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  params: Record<string, any>;

  @Column({ default: 0 })
  score: number;

  @Column({ default: 'pending' })
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

  @Column({ nullable: true })
  error: string;

  @Column({ nullable: true })
  errorDetails: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ nullable: true })
  durationSeconds: number;

  @Column({ nullable: true })
  seed: number;

  @Column({ nullable: true })
  artifactPath: string;

  @Column({ nullable: true })
  stoppedAt: Date;

  @Column({ nullable: true })
  stoppedById: string;
}

@Entity('experiment_metrics')
export class ExperimentMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  experimentId: string;

  @Column()
  @Index()
  metricName: string;

  @Column({ type: 'decimal', precision: 10, scale: 6 })
  value: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}