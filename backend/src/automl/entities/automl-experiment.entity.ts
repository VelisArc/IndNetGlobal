import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { AutoMLTrial } from './automl-trial.entity';
import { AutoMLModel } from './automl-model.entity';

export enum AutoMLTaskType {
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  TIME_SERIES_FORECASTING = 'time_series_forecasting',
  NLP_CLASSIFICATION = 'nlp_classification',
  NLP_NER = 'nlp_ner',
  IMAGE_CLASSIFICATION = 'image_classification',
  OBJECT_DETECTION = 'object_detection',
  ANOMALY_DETECTION = 'anomaly_detection',
  RECOMMENDATION = 'recommendation',
  CLUSTERING = 'clustering',
}

export enum AutoMLStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  PAUSED = 'paused',
}

export enum AutoMLFramework {
  AUTO_SKLEARN = 'auto_sklearn',
  H2O = 'h2o',
  TPOT = 'tpot',
  AUTO_KERAS = 'auto_keras',
  FLAML = 'flaml',
  OPTUNA = 'optuna',
  RAY_TUNE = 'ray_tune',
  CUSTOM = 'custom',
}

export enum AutoMLMetric {
  ACCURACY = 'accuracy',
  F1_SCORE = 'f1_score',
  PRECISION = 'precision',
  RECALL = 'recall',
  ROC_AUC = 'roc_auc',
  PR_AUC = 'pr_auc',
  LOG_LOSS = 'log_loss',
  MSE = 'mse',
  RMSE = 'rmse',
  MAE = 'mae',
  R2_SCORE = 'r2_score',
  MAPE = 'mape',
  SMAPE = 'smape',
  BLEU = 'bleu',
  ROUGE = 'rouge',
  IOU = 'iou',
  MAP = 'map',
  NDCG = 'ndcg',
  SILHOUETTE = 'silhouette',
  CALINSKI_HARABASZ = 'calinski_harabasz',
}

@Entity('automl_experiments')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'taskType'])
export class AutoMLExperiment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: AutoMLTaskType,
  })
  taskType: AutoMLTaskType;

  @Column({
    type: 'enum',
    enum: AutoMLStatus,
    default: AutoMLStatus.PENDING,
  })
  status: AutoMLStatus;

  @Column({
    type: 'enum',
    enum: AutoMLFramework,
    default: AutoMLFramework.OPTUNA,
  })
  framework: AutoMLFramework;

  @Column({
    type: 'enum',
    enum: AutoMLMetric,
  })
  optimizationMetric: AutoMLMetric;

  @Column({ type: 'varchar', length: 50, default: 'maximize' })
  optimizationDirection: 'maximize' | 'minimize';

  @Column({ type: 'int', default: 100 })
  maxTrials: number;

  @Column({ type: 'int', default: 3600 })
  maxRuntimeSeconds: number;

  @Column({ type: 'int', default: 1 })
  maxConcurrentTrials: number;

  @Column({ type: 'jsonb', nullable: true })
  searchSpace: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  featureEngineeringConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  modelSelectionConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  hyperparameterConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  resourceConstraints: Record<string, any>;

  @Column({ type: 'varchar', length: 255, nullable: true })
  datasetId: string;

  @Column({ type: 'jsonb', nullable: true })
  datasetConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  trainTestSplit: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  crossValidationConfig: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  bestTrial: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  bestModelMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  leaderboard: Record<string, any>[];

  @Column({ type: 'int', default: 0 })
  completedTrials: number;

  @Column({ type: 'int', default: 0 })
  failedTrials: number;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @OneToMany(() => AutoMLTrial, (trial) => trial.experiment)
  trials: AutoMLTrial[];

  @OneToMany(() => AutoMLModel, (model) => model.experiment)
  models: AutoMLModel[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;
}