import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { AutoMLExperiment } from './automl.entity';

@Entity('automl_trials')
@Index(['experimentId', 'status'])
@Index(['experimentId', 'rank'])
@Index(['algorithm', 'status'])
@Index(['startedAt'])
export class AutoMLTrial {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  experimentId: string;

  @ManyToOne(() => AutoMLExperiment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'experiment_id' })
  experiment: AutoMLExperiment;

  @Column({ length: 100 })
  algorithm: string;

  @Column({ type: 'jsonb' })
  hyperparameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  suggestedBy: {
    strategy: 'RANDOM' | 'GRID' | 'BAYESIAN' | 'HYPERBAND' | 'POPULATION_BASED' | 'EVOLUTIONARY' | 'CMA_ES' | 'TPE' | 'SMAC' | 'BORE';
    parentTrialIds?: string[];
    acquisitionFunction?: string;
  };

  @Column({ type: 'varchar', length: 20 })
  status: 'pending' | 'running' | 'completed' | 'failed' | 'pruned' | 'cancelled';

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  validationMetrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  testMetrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  fairnessMetrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  explainabilityResults: {
    featureImportance: Record<string, number>;
    shapValues?: any;
    limeExplanations?: any;
    partialDependence?: any;
    individualConditionalExpectation?: any;
  };

  @Column({ type: 'text', nullable: true })
  modelPath: string;

  @Column({ type: 'int', nullable: true })
  modelSizeMb: number;

  @Column({ type: 'jsonb', nullable: true })
  modelMetadata: {
    framework: string;
    frameworkVersion: string;
    pythonVersion: string;
    dependencies: Record<string, string>;
    inputSchema: any;
    outputSchema: any;
    signature: any;
  };

  @Column({ type: 'int', nullable: true })
  trainingTimeSeconds: number;

  @Column({ type: 'int', nullable: true })
  validationTimeSeconds: number;

  @Column({ type: 'jsonb', nullable: true })
  resourceUsage: {
    peakCpuPercent: number;
    peakMemoryMb: number;
    peakGpuPercent?: number;
    peakGpuMemoryMb?: number;
    networkBytesIn: number;
    networkBytesOut: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  trainingHistory: Array<{
    epoch: number;
    metrics: Record<string, number>;
    validationMetrics: Record<string, number>;
    timestamp: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  checkpoints: Array<{
    epoch: number;
    path: string;
    metrics: Record<string, number>;
  }>;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', default: 0 })
  rank: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}