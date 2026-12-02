import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';

export enum PredictiveModelType {
  DEMAND_FORECASTING = 'demand_forecasting',
  SPEND_PREDICTION = 'spend_prediction',
  SUPPLIER_RISK = 'supplier_risk',
  ANOMALY_DETECTION = 'anomaly_detection',
  PRICE_OPTIMIZATION = 'price_optimization',
  LEAD_TIME_PREDICTION = 'lead_time_prediction',
  INVENTORY_OPTIMIZATION = 'inventory_optimization',
  CATEGORY_CLASSIFICATION = 'category_classification',
  CONTRACT_ANALYSIS = 'contract_analysis',
  FRAUD_DETECTION = 'fraud_detection',
  CHURN_PREDICTION = 'churn_prediction',
  CUSTOM = 'custom',
}

export enum ModelFramework {
  PYTORCH = 'pytorch',
  TENSORFLOW = 'tensorflow',
  SCIKIT_LEARN = 'scikit_learn',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  PROPHET = 'prophet',
  CUSTOM = 'custom',
}

export enum ModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  TRAINED = 'trained',
  DEPLOYED = 'deployed',
  DEPRECATED = 'deprecated',
  FAILED = 'failed',
}

export enum TrainingStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

@Entity('predictive_models')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'model_type'])
export class PredictiveModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: PredictiveModelType,
  })
  model_type: PredictiveModelType;

  @Column({
    type: 'enum',
    enum: ModelFramework,
  })
  framework: ModelFramework;

  @Column({ type: 'text', nullable: true })
  framework_version: string;

  @Column({ type: 'jsonb', nullable: true })
  hyperparameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  feature_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  training_data_config: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ModelStatus,
    default: ModelStatus.DRAFT,
  })
  status: ModelStatus;

  @Column({ type: 'jsonb', nullable: true })
  model_artifact: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  evaluation_metrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  shap_config: Record<string, any>;

  @Column({ nullable: true })
  deployed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  deployed_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'deployed_by' })
  deployedBy: User;

  @Column({ nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ModelTrainingRun, (run) => run.model)
  training_runs: ModelTrainingRun[];

  @OneToMany(() => ModelPrediction, (prediction) => prediction.model)
  predictions: ModelPrediction[];
}

@Entity('model_training_runs')
@Index(['organization_id', 'model_id', 'status'])
@Index(['model_id', 'started_at'])
export class ModelTrainingRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  model_id: string;

  @ManyToOne(() => PredictiveModel, (model) => model.training_runs)
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @Column({
    type: 'enum',
    enum: TrainingStatus,
    default: TrainingStatus.PENDING,
  })
  status: TrainingStatus;

  @Column({ type: 'jsonb', nullable: true })
  training_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  training_metrics: Record<string, number>;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'uuid', nullable: true })
  triggered_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'triggered_by' })
  triggeredBy: User;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('model_predictions')
@Index(['organization_id', 'model_id', 'created_at'])
@Index(['organization_id', 'entity_type', 'entity_id'])
@Index(['model_id', 'prediction_type'])
export class ModelPrediction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  model_id: string;

  @ManyToOne(() => PredictiveModel, (model) => model.predictions)
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @Column({ length: 100 })
  entity_type: string;

  @Column({ type: 'uuid' })
  entity_id: string;

  @Column({ length: 50 })
  prediction_type: string;

  @Column({ type: 'jsonb' })
  input_features: Record<string, any>;

  @Column({ type: 'jsonb' })
  prediction_result: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  shap_explanations: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  confidence_score: number;

  @Column({ nullable: true })
  actual_value: number;

  @Column({ nullable: true })
  actual_timestamp: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('demand_forecasts')
@Index(['organization_id', 'product_id', 'forecast_date'])
@Index(['organization_id', 'warehouse_id', 'forecast_date'])
@Index(['product_id', 'forecast_date'])
export class DemandForecast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  warehouse_id: string;

  @Column({ type: Date })
  forecast_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  predicted_demand: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  lower_bound: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  upper_bound: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  mape: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  bias: number;

  @Column({ type: 'jsonb', nullable: true })
  model_features: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => PredictiveModel, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @Column({ length: 50, default: 'daily' })
  granularity: string;

  @Column({ type: 'int', default: 1 })
  horizon_days: number;

  @Column({ nullable: true })
  generated_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'generated_by' })
  generatedBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('spend_predictions')
@Index(['organization_id', 'category_id', 'prediction_period'])
@Index(['organization_id', 'prediction_period'])
export class SpendPrediction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  category_id: string;

  @Column({ type: Date })
  prediction_period: Date;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  predicted_spend: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  lower_bound: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  upper_bound: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  mape: number;

  @Column({ type: 'jsonb', nullable: true })
  breakdown: Record<string, number>;

  @Column({ type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => PredictiveModel, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('supplier_risk_predictions')
@Index(['organization_id', 'supplier_id', 'created_at'])
@Index(['organization_id', 'risk_level'])
export class SupplierRiskPrediction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_id: string;

  @Column({ type: 'int' })
  risk_score: number;

  @Column({ length: 20 })
  risk_level: string;

  @Column({ type: 'jsonb' })
  risk_factors: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  contributing_signals: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => PredictiveModel, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @Column({ nullable: true })
  valid_until: Date;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('anomaly_detections')
@Index(['organization_id', 'entity_type', 'entity_id', 'detected_at'])
@Index(['organization_id', 'anomaly_type', 'severity'])
@Index(['organization_id', 'status'])
export class AnomalyDetection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  entity_type: string;

  @Column({ type: 'uuid' })
  entity_id: string;

  @Column({ length: 50 })
  anomaly_type: string;

  @Column({ length: 20 })
  severity: string;

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  anomaly_score: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  threshold: number;

  @Column({ type: 'jsonb' })
  expected_pattern: Record<string, any>;

  @Column({ type: 'jsonb' })
  actual_pattern: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  contributing_features: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['open', 'acknowledged', 'investigating', 'resolved', 'suppressed', 'false_positive'],
    default: 'open',
  })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignedTo: User;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'acknowledged_by' })
  acknowledgedBy: User;

  @Column({ nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ nullable: true })
  resolved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => PredictiveModel, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @CreateDateColumn({ name: 'detected_at' })
  detectedAt: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('price_optimization_recommendations')
@Index(['organization_id', 'product_id', 'created_at'])
@Index(['organization_id', 'status'])
export class PriceOptimizationRecommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  current_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  recommended_price: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  expected_volume_change_pct: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  expected_revenue_change_pct: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  expected_margin_change_pct: number;

  @Column({ type: 'jsonb' })
  price_elasticity: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  competitor_analysis: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  demand_forecast: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => PredictiveModel, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @Column({
    type: 'enum',
    enum: ['pending', 'approved', 'rejected', 'implemented', 'expired'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewedBy: User;

  @Column({ nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('lead_time_predictions')
@Index(['organization_id', 'product_id', 'supplier_id', 'prediction_date'])
@Index(['organization_id', 'supplier_id', 'prediction_date'])
export class LeadTimePrediction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid' })
  supplier_id: string;

  @Column({ type: 'int' })
  predicted_lead_time_days: number;

  @Column({ type: 'int', nullable: true })
  lower_bound_days: number;

  @Column({ type: 'int', nullable: true })
  upper_bound_days: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  confidence_level: number;

  @Column({ type: 'jsonb', nullable: true })
  influencing_factors: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => PredictiveModel, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @Column({ type: Date })
  prediction_date: Date;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('inventory_optimization_recommendations')
@Index(['organization_id', 'product_id', 'warehouse_id', 'created_at'])
@Index(['organization_id', 'recommendation_type'])
export class InventoryOptimizationRecommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid' })
  warehouse_id: string;

  @Column({ length: 50 })
  recommendation_type: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  current_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  recommended_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  expected_cost_savings: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  service_level_target: number;

  @Column({ type: 'jsonb' })
  rationale: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  simulation_results: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => PredictiveModel, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @Column({
    type: 'enum',
    enum: ['pending', 'approved', 'rejected', 'implemented', 'expired'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewedBy: User;

  @Column({ nullable: true })
  reviewed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('model_performance_tracking')
@Index(['organization_id', 'model_id', 'tracking_date'])
@Index(['model_id', 'tracking_date'])
export class ModelPerformanceTracking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  model_id: string;

  @ManyToOne(() => PredictiveModel)
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @Column({ type: Date })
  tracking_date: Date;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  accuracy: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  precision: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  recall: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  f1_score: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  mape: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  rmse: number;

  @Column({ type: 'int', nullable: true })
  predictions_count: number;

  @Column({ type: 'int', nullable: true })
  correct_predictions: number;

  @Column({ type: 'jsonb', nullable: true })
  drift_metrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  feature_importance: Record<string, number>;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('what_if_scenarios')
@Index(['organization_id', 'scenario_type', 'created_at'])
export class WhatIfScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50 })
  scenario_type: string;

  @Column({ type: 'jsonb' })
  base_parameters: Record<string, any>;

  @Column({ type: 'jsonb' })
  scenario_parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  simulation_results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  comparison_metrics: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('predictive_alerts')
@Index(['organization_id', 'alert_type', 'status', 'created_at'])
@Index(['organization_id', 'severity', 'created_at'])
export class PredictiveAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50 })
  alert_type: string;

  @Column({ length: 100 })
  entity_type: string;

  @Column({ type: 'uuid' })
  entity_id: string;

  @Column({ length: 20 })
  severity: string;

  @Column({ type: 'text' })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  recommended_actions: string[];

  @Column({ type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => PredictiveModel, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @Column({
    type: 'enum',
    enum: ['active', 'acknowledged', 'resolved', 'dismissed'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'acknowledged_by' })
  acknowledgedBy: User;

  @Column({ nullable: true })
  acknowledged_at: Date;

  @Column({ nullable: true })
  resolved_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
