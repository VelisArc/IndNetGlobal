import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { ExperimentRun } from './experiment-run.entity';

export enum ExperimentStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  DELETED = 'deleted',
}

export enum ExperimentType {
  TRAINING = 'training',
  HYPERPARAMETER_TUNING = 'hyperparameter_tuning',
  AUTOML = 'automl',
  A_B_TEST = 'a_b_test',
  EVALUATION = 'evaluation',
  CUSTOM = 'custom',
}

@Entity('ml_experiments')
@Index(['organizationId', 'status'])
@Index(['name'])
@Index(['createdBy'])
export class Experiment {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ExperimentType, default: ExperimentType.TRAINING })
  type: ExperimentType;

  @Column({ type: 'enum', enum: ExperimentStatus, default: ExperimentStatus.ACTIVE })
  status: ExperimentStatus;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('uuid')
  createdBy: string;

  @Column('uuid', { nullable: true })
  projectId: string;

  @Column('jsonb', { nullable: true })
  config: ExperimentConfig;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => ExperimentRun, run => run.experiment)
  runs: ExperimentRun[];
}

export interface ExperimentConfig {
  artifactLocation?: string;
  objective?: string;
  metric?: string;
  direction?: 'minimize' | 'maximize';
  maxRuns?: number;
  maxDurationSeconds?: number;
  searchSpace?: Record<string, any>;
  earlyStopping?: EarlyStoppingConfig;
  resources?: ResourceConfig;
}

export interface EarlyStoppingConfig {
  enabled: boolean;
  minRuns: number;
  patience: number;
  minDelta: number;
}

export interface ResourceConfig {
  cpu?: string;
  memory?: string;
  gpu?: string;
  gpuType?: string;
  replicas?: number;
}
