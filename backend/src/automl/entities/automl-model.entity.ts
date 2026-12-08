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
import { Organization } from '../../iam/entities/organization.entity';

export enum AutoMLModelStatus {
  TRAINING = 'training',
  TRAINED = 'trained',
  DEPLOYED = 'deployed',
  ARCHIVED = 'archived',
  FAILED = 'failed',
}

export enum AutoMLModelStage {
  DEVELOPMENT = 'development',
  STAGING = 'staging',
  PRODUCTION = 'production',
}

@Entity('automl_models')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'stage'])
@Index(['experimentId'])
export class AutoMLModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  experimentId: string;

  @ManyToOne(() => AutoMLExperiment, (exp) => exp.models, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'experimentId' })
  experiment: AutoMLExperiment;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 100 })
  version: string;

  @Column({
    type: 'enum',
    enum: AutoMLModelStatus,
    default: AutoMLModelStatus.TRAINING,
  })
  status: AutoMLModelStatus;

  @Column({
    type: 'enum',
    enum: AutoMLModelStage,
    default: AutoMLModelStage.DEVELOPMENT,
  })
  stage: AutoMLModelStage;

  @Column({ type: 'jsonb', nullable: true })
  hyperparameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  featureEngineeringPipeline: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  modelArchitecture: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  trainingMetrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  validationMetrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  testMetrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  crossValidationMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  featureImportance: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  modelSize: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  inferenceLatency: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  explainabilityReport: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  driftDetectionConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  monitoringConfig: Record<string, any>;

  @Column({ type: 'varchar', length: 500, nullable: true })
  modelArtifactPath: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  preprocessingArtifactPath: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  onnxModelPath: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  framework: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  frameworkVersion: string;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: Record<string, string>;

  @Column({ type: 'uuid', nullable: true })
  deployedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  deployedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  promotedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  promotedAt: Date;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'jsonb', nullable: true })
  tags: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'boolean', default: false })
  isChampion: boolean;

  @Column({ type: 'jsonb', nullable: true })
  abTestConfig: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;
}