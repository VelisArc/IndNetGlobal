import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AutoMLExperiment } from './automl-experiment.entity';

export enum AutoMLTrialStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  PRUNED = 'pruned',
}

@Entity('automl_trials')
@Index(['experimentId', 'status'])
@Index(['experimentId', 'trialNumber'])
export class AutoMLTrial {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  experimentId: string;

  @ManyToOne(() => AutoMLExperiment, (exp) => exp.trials, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'experimentId' })
  experiment: AutoMLExperiment;

  @Column({ type: 'int' })
  trialNumber: number;

  @Column({
    type: 'enum',
    enum: AutoMLTrialStatus,
    default: AutoMLTrialStatus.PENDING,
  })
  status: AutoMLTrialStatus;

  @Column({ type: 'jsonb', nullable: true })
  hyperparameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  featureEngineeringPipeline: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  modelArchitecture: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  trainingConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  featureImportance: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  intermediateMetrics: Record<string, any>[];

  @Column({ type: 'float', nullable: true })
  primaryMetricValue: number;

  @Column({ type: 'jsonb', nullable: true })
  resourceUsage: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'text', nullable: true })
  logs: string;

  @Column({ type: 'jsonb', nullable: true })
  artifacts: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', nullable: true })
  durationSeconds: number;

  @Column({ type: 'boolean', default: false })
  isPruned: boolean;

  @Column({ type: 'jsonb', nullable: true })
  pruningReason: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  epoch: number;

  @Column({ type: 'jsonb', nullable: true })
  checkpoint: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}