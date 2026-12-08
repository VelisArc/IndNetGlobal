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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ModelType {
  REGRESSION = 'regression',
  CLASSIFICATION = 'classification',
  TIME_SERIES = 'time_series',
  CLUSTERING = 'clustering',
  ANOMALY_DETECTION = 'anomaly_detection',
  RECOMMENDATION = 'recommendation',
  FORECASTING = 'forecasting',
}

export enum ModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  TRAINED = 'trained',
  DEPLOYED = 'deployed',
  DEPRECATED = 'deprecated',
  FAILED = 'failed',
}

export enum PredictionStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

/** Health classification of a deployed prediction model. */
export enum ModelHealthStatus {
  HEALTHY = 'healthy',
  DEGRADED = 'degraded',
  UNHEALTHY = 'unhealthy',
  UNKNOWN = 'unknown',
}

@Entity('prediction_models')
@Index(['organization_id', 'status'])
@Index(['model_type'])
@Index(['created_at'])
export class PredictionModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ModelType })
  model_type: ModelType;

  @Column({ type: 'varchar', length: 50, nullable: true })
  algorithm: string;

  @Column({ type: 'enum', enum: ModelStatus, default: ModelStatus.DRAFT })
  status: ModelStatus;

  @Column({ type: 'jsonb', default: {} })
  hyperparameters: any;

  @Column({ type: 'jsonb', default: {} })
  feature_config: any;

  @Column({ type: 'jsonb', default: {} })
  training_config: any;

  @Column({ type: 'jsonb', default: {} })
  evaluation_metrics: any;

  @Column({ type: 'jsonb', default: {} })
  training_data_info: any;

  @Column({ type: 'jsonb', default: {} })
  model_artifact: any;

  @Column({ type: 'text', nullable: true })
  model_uri: string;

  @Column({ type: 'text', nullable: true })
  version: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  accuracy: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  precision_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  recall_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  f1_score: number;

  @Column({ type: 'integer', default: 0 })
  total_predictions: number;

  @Column({ type: 'integer', default: 0 })
  successful_predictions: number;

  @Column({ type: 'integer', default: 0 })
  failed_predictions: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_trained_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_deployed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('model_predictions')
@Index(['organization_id', 'model_id'])
@Index(['prediction_status'])
@Index(['created_at'])
export class ModelPrediction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  model_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'jsonb', default: {} })
  input_features: any;

  @Column({ type: 'jsonb', nullable: true })
  prediction_result: any;

  @Column({ type: 'enum', enum: PredictionStatus, default: PredictionStatus.PENDING })
  prediction_status: PredictionStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ type: 'jsonb', default: {} })
  explanation: any;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'integer', default: 0 })
  execution_time_ms: number;

  @CreateDateColumn()
  created_at: Date;
}
