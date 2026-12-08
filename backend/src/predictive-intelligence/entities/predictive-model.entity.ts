import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum PredictiveModelType {
  DEMAND_FORECASTING = 'demand_forecasting',
  SUPPLY_FORECASTING = 'supply_forecasting',
  PRICE_FORECASTING = 'price_forecasting',
  RISK_FORECASTING = 'risk_forecasting',
  ANOMALY_FORECASTING = 'anomaly_forecasting',
  INVENTORY_OPTIMIZATION = 'inventory_optimization',
  CAPACITY_PLANNING = 'capacity_planning',
  CASH_FLOW_FORECASTING = 'cash_flow_forecasting',
  REVENUE_FORECASTING = 'revenue_forecasting',
  CHURN_PREDICTION = 'churn_prediction',
  LEAD_SCORING = 'lead_scoring',
  SUPPLIER_RISK_SCORING = 'supplier_risk_scoring',
  EQUIPMENT_FAILURE_PREDICTION = 'equipment_failure_prediction',
  QUALITY_PREDICTION = 'quality_prediction',
  DELAY_PREDICTION = 'delay_prediction',
}

export enum ModelAlgorithm {
  PROPHET = 'prophet',
  ARIMA = 'arima',
  SARIMA = 'sarima',
  LSTM = 'lstm',
  GRU = 'gru',
  TRANSFORMER = 'transformer',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  RANDOM_FOREST = 'random_forest',
  GRADIENT_BOOSTING = 'gradient_boosting',
  LINEAR_REGRESSION = 'linear_regression',
  RIDGE_REGRESSION = 'ridge_regression',
  LASSO_REGRESSION = 'lasso_regression',
  ELASTIC_NET = 'elastic_net',
  ENSEMBLE = 'ensemble',
  AUTO_ML = 'auto_ml',
}

export enum ModelStatus {
  TRAINING = 'training',
  TRAINED = 'trained',
  DEPLOYED = 'deployed',
  ARCHIVED = 'archived',
  FAILED = 'failed',
  NEEDS_RETRAIN = 'needs_retrain',
}

@Entity('predictive_models')
@Index(['organization_id', 'model_type'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'algorithm'])
export class PredictiveModelEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @Column({ name: 'name', length: 300 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({
    name: 'model_type',
    type: 'enum',
    enum: PredictiveModelType,
  })
  model_type: PredictiveModelType;

  @Column({
    name: 'algorithm',
    type: 'enum',
    enum: ModelAlgorithm,
  })
  algorithm: ModelAlgorithm;

  @Column({
    name: 'status',
    type: 'enum',
    enum: ModelStatus,
    default: ModelStatus.TRAINING,
  })
  status: ModelStatus;

  @Column({ name: 'version', length: 50, default: '1.0.0' })
  version: string;

  @Column({ name: 'target_variable', length: 200 })
  target_variable: string;

  @Column({ name: 'feature_columns', type: 'jsonb', default: [] })
  feature_columns: string[];

  @Column({ name: 'hyperparameters', type: 'jsonb', default: {} })
  hyperparameters: Record<string, any>;

  @Column({ name: 'training_config', type: 'jsonb', default: {} })
  training_config: Record<string, any>;

  @Column({ name: 'training_data_hash', nullable: true })
  training_data_hash: string;

  @Column({ name: 'training_data_size', type: 'int', default: 0 })
  training_data_size: number;

  @Column({ name: 'training_duration_seconds', type: 'int', nullable: true })
  training_duration_seconds: number;

  @Column({ name: 'validation_metrics', type: 'jsonb', default: {} })
  validation_metrics: Record<string, number>;

  @Column({ name: 'test_metrics', type: 'jsonb', default: {} })
  test_metrics: Record<string, number>;

  @Column({ name: 'feature_importance', type: 'jsonb', nullable: true })
  feature_importance: Record<string, number>;

  @Column({ name: 'model_artifact_path', nullable: true })
  model_artifact_path: string;

  @Column({ name: 'endpoint_url', nullable: true })
  endpoint_url: string;

  @Column({ name: 'deployment_config', type: 'jsonb', default: {} })
  deployment_config: Record<string, any>;

  @Column({ name: 'accuracy_threshold', type: 'decimal', precision: 5, scale: 2, default: 70 })
  accuracy_threshold: number;

  @Column({ name: 'drift_threshold', type: 'decimal', precision: 5, scale: 2, default: 10 })
  drift_threshold: number;

  @Column({ name: 'retrain_schedule', nullable: true })
  retrain_schedule: string;

  @Column({ name: 'last_trained_at', type: 'timestamptz', nullable: true })
  last_trained_at: Date;

  @Column({ name: 'last_deployed_at', type: 'timestamptz', nullable: true })
  last_deployed_at: Date;

  @Column({ name: 'next_scheduled_retrain', type: 'timestamptz', nullable: true })
  next_scheduled_retrain: Date;

  @Column({ name: 'tags', type: 'jsonb', default: [] })
  tags: string[];

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ name: 'created_by', nullable: true })
  created_by: string;

  @Column({ name: 'updated_by', nullable: true })
  updated_by: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}