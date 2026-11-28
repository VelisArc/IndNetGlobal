import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ForecastType {
  DEMAND = 'demand',
  PRICE = 'price',
  SUPPLIER_PERFORMANCE = 'supplier_performance',
  INVENTORY = 'inventory',
  SPEND = 'spend',
  REVENUE = 'revenue',
  CASH_FLOW = 'cash_flow',
  CAPACITY = 'capacity',
  WORKFORCE = 'workforce',
  CUSTOM = 'custom',
}

export enum ForecastMethod {
  ARIMA = 'arima',
  SARIMA = 'sarima',
  PROPHET = 'prophet',
  LSTM = 'lstm',
  GRU = 'gru',
  NEURAL_NETWORK = 'neural_network',
  ETS = 'ets',
  CROSTON = 'croston',
  TRANSFORMER = 'transformer',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  RANDOM_FOREST = 'random_forest',
  LINEAR_REGRESSION = 'linear_regression',
  EXPONENTIAL_SMOOTHING = 'exponential_smoothing',
  HOLT_WINTERS = 'holt_winters',
  MOVING_AVERAGE = 'moving_average',
  ENSEMBLE = 'ensemble',
  AUTO = 'auto',
  CUSTOM = 'custom',
}

export enum ForecastStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  VALIDATING = 'validating',
  READY = 'ready',
  FAILED = 'failed',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
}

export enum ForecastFrequency {
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  BIWEEKLY = 'biweekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
  CUSTOM = 'custom',
}

export interface ForecastRequest {
  organization_id: string;
  created_by: string;
  name: string;
  description?: string;
  type: ForecastType;
  method: ForecastMethod;
  frequency: ForecastFrequency;
  horizon: number;
  training_data: ForecastTrainingDataConfig;
  entity_type?: string;
  entity_id?: string;
  custom_model_id?: string;
  history_periods?: number;
  external_features?: ExternalFeature[];
  hyperparameters?: Record<string, any>;
  validation_config?: ValidationConfig;
  tags?: string[];
}

export interface ForecastTrainingDataConfig {
  source?: string;
  start_date?: string;
  end_date?: string;
  features?: string[];
  data?: TrainingDataPoint[];
}

export interface TrainingDataPoint {
  timestamp: string;
  value: number;
  features?: Record<string, any>;
}

export interface ExternalFeature {
  name: string;
  type: 'numeric' | 'categorical' | 'datetime' | 'boolean';
  source: string;
  transformation?: string;
}

export interface ValidationConfig {
  split: 'time_series' | 'random' | 'walk_forward';
  train_ratio: number;
  validation_horizon: number;
  gap: number;
  metrics: ('mape' | 'rmse' | 'mae' | 'smape' | 'r2' | 'accuracy')[];
}

@Entity('forecasts')
@Index(['organizationId', 'status'])
@Index(['type', 'status'])
@Index(['createdBy'])
export class Forecast {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid')
  createdBy: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ForecastType })
  type: ForecastType;

  @Column({ type: 'enum', enum: ForecastMethod })
  method: ForecastMethod;

  @Column({ type: 'enum', enum: ForecastFrequency })
  frequency: ForecastFrequency;

  @Column('int')
  horizon: number;

  @Column({ type: 'enum', enum: ForecastStatus, default: 'draft' })
  status: string;

  @Column('jsonb', { nullable: true })
  trainingData: ForecastTrainingDataConfig;

  @Column('jsonb', { nullable: true })
  externalFeatures: ExternalFeature[];

  @Column('jsonb', { nullable: true })
  hyperparameters: Record<string, any>;

  @Column('jsonb', { nullable: true })
  validationConfig: ValidationConfig;

  @Column('jsonb', { nullable: true })
  validationResults: ValidationResult[];

  @Column('jsonb', { nullable: true })
  validation_metrics: Partial<AccuracyMetrics> & Pick<AccuracyMetrics, 'mae' | 'mape' | 'rmse'>;

  @Column('jsonb', { nullable: true })
  backtest_results: Array<{
    period: string;
    actual: number;
    predicted: number;
    lower_bound: number;
    upper_bound: number;
  }>;

  @Column('jsonb', { nullable: true })
  predictions: PredictionPoint[];

  @Column('jsonb', { nullable: true })
  accuracyMetrics: AccuracyMetrics;

  @Column('jsonb', { nullable: true })
  feature_importance: FeatureImportance[];

  @Column('varchar', { length: 100, nullable: true })
  entity_type: string;

  @Column('varchar', { length: 100, nullable: true })
  entity_id: string;

  @Column('uuid', { nullable: true })
  custom_model_id: string;

  @Column('int', { default: 12 })
  history_periods: number;

  @Column('jsonb', { nullable: true })
  model_artifacts: Record<string, any>;

  @Column('decimal', { precision: 12, scale: 6, nullable: true })
  training_cost_usd: number;

  @Column('text', { nullable: true })
  error_message: string;

  @Column('timestamp', { nullable: true })
  training_started_at: Date;

  @Column('timestamp', { nullable: true })
  training_completed_at: Date;

  @Column('jsonb', { nullable: true })
  residuals: ResidualAnalysis;

  @Column('jsonb', { nullable: true })
  seasonality: SeasonalityInfo;

  @Column('jsonb', { nullable: true })
  trend: TrendInfo;

  @Column('jsonb', { nullable: true })
  scenarios: ScenarioAnalysis[];

  @Column('jsonb', { nullable: true })
  driftDetection: DriftDetectionConfig;

  @Column('jsonb', { nullable: true })
  monitoringConfig: MonitoringConfig;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('timestamp', { nullable: true })
  trainedAt: Date;

  @Column('timestamp', { nullable: true })
  validatedAt: Date;

  @Column('timestamp', { nullable: true })
  deployedAt: Date;

  @Column('timestamp', { nullable: true })
  lastPredictionAt: Date;

  @Column('uuid', { nullable: true })
  modelVersionId: string;

  @Column('uuid', { nullable: true })
  pipelineRunId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface ValidationResult {
  fold: number;
  trainStart: string;
  trainEnd: string;
  valStart: string;
  valEnd: string;
  metrics: Record<string, number>;
  predictions: number[];
  actuals: number[];
}

export interface ForecastResult {
  forecast: Forecast;
  predictions: PredictionPoint[];
  metrics: Forecast['validation_metrics'];
}

export interface AccuracyMetrics {
  mape: number;
  rmse: number;
  mae: number;
  mse?: number;
  mase?: number;
  smape: number;
  r2: number;
  mae_percentage: number;
  bias: number;
  coverage: number;
}

export interface FeatureImportance {
  feature: string;
  importance: number;
  rank?: number;
}

export interface ResidualAnalysis {
  mean: number;
  std: number;
  skewness: number;
  kurtosis: number;
  autocorrelation: number[];
  ljung_box_p_value: number;
  heteroscedasticity: boolean;
}

export interface SeasonalityInfo {
  detected: boolean;
  periods: number[];
  strength: number;
  type: 'additive' | 'multiplicative';
}

export interface TrendInfo {
  detected: boolean;
  direction: 'increasing' | 'decreasing' | 'stable';
  slope: number;
  significance: number;
  change_points: ChangePoint[];
}

export interface ChangePoint {
  timestamp: string;
  confidence: number;
  magnitude: number;
}

export interface PredictionPoint {
  timestamp: string;
  predicted: number;
  lower_bound: number;
  upper_bound: number;
  confidence: number;
}

export interface ScenarioAnalysis {
  name: string;
  description: string;
  adjustments: Record<string, number>;
  predictions: PredictionPoint[];
  impact: ScenarioImpact;
}

export interface ScenarioImpact {
  total_change: number;
  percentage_change: number;
  key_drivers: string[];
  risk_level: 'low' | 'medium' | 'high';
}

export interface DriftDetectionConfig {
  enabled: boolean;
  method: 'psi' | 'ks' | 'adwin' | 'kswin' | 'custom';
  threshold: number;
  window_size: number;
  check_frequency: string;
  alert_on_drift: boolean;
}

export interface MonitoringConfig {
  enabled: boolean;
  metrics: ('mape' | 'rmse' | 'mae' | 'coverage' | 'bias' | 'drift')[];
  thresholds: Record<string, { warning: number; critical: number }>;
  alert_channels: string[];
  check_frequency: string;
}
