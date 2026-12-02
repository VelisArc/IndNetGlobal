import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Lifecycle states of an executed analytical query. */
export enum QueryStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
}

/**
 * Predictive analytics model registry.
 *
 * A model is a versioned, tenant-scoped artefact that maps a named feature set
 * onto a target field of a target entity type. Training configuration and the
 * trained metric set are stored as structured JSON so a model can be audited
 * after the fact without replaying the training run.
 */
export enum PredictiveModelType {
  FORECAST = 'forecast',
  ARIMA = 'arima',
  PROPHET = 'prophet',
  LSTM = 'lstm',
  TRANSFORMER = 'transformer',
  XGBOOST = 'xgboost',
  ANOMALY_DETECTION = 'anomaly_detection',
  ISOLATION_FOREST = 'isolation_forest',
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  LINEAR_REGRESSION = 'linear_regression',
  RANDOM_FOREST = 'random_forest',
  GRADIENT_BOOSTING = 'gradient_boosting',
  LIGHTGBM = 'lightgbm',
  ENSEMBLE = 'ensemble',
  AUTO_ENCODER = 'auto_encoder',
}

export enum PredictiveModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  TRAINED = 'trained',
  DEPLOYED = 'deployed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export enum PredictionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

/** Training-time split and cross-validation configuration for a model. */
export interface TrainingConfig {
  trainSplit: number;
  valSplit: number;
  testSplit: number;
  crossValidation: boolean;
  cvFolds: number;
  epochs?: number;
  learningRate?: number;
  batchSize?: number;
  earlyStopping?: boolean;
  randomSeed?: number;
}

/** Forecast horizon, seasonality and confidence configuration. */
export interface ForecastConfig {
  horizon: number;
  frequency: 'hourly' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  seasonalityMode?: 'additive' | 'multiplicative';
  seasonalityPeriods?: number[];
  confidenceLevel?: number;
  includeHistory?: boolean;
  historyLength?: number;
  exogenousVariables?: string[];
}

/** One forecast result including per-point prediction intervals. */
export interface ForecastResult {
  points: Array<{
    timestamp: Date;
    value: number;
    lower?: number;
    upper?: number;
  }>;
  method: PredictiveModelType | string;
  horizon: number;
  frequency: string;
  confidenceLevel: number;
}

export interface AnomalyDetectionConfig {
  /** Z-score / statistical cut-off above which a point is an anomaly. */
  threshold?: number;
  method?: 'zscore' | 'iqr' | 'isolation_forest' | 'autoencoder' | 'custom';
  sensitivity?: number | 'low' | 'medium' | 'high';
  windowSize?: number;
  minSeverity?: 'low' | 'medium' | 'high' | 'critical';
  returnScores?: boolean;
}

export interface AnomalyResult {
  timestamp: Date;
  value: number;
  score: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  isAnomaly: boolean;
  explanation?: string;
  expectedValue?: number;
  deviation?: number;
  zScore?: number;
  confidenceLevel?: number;
  mean?: number;
  std?: number;
  windowSize?: number;
}

export interface ScenarioAnalysisConfig {
  baseline?: Record<string, number>;
  scenarios: Array<{
    name: string;
    adjustments: Record<string, number>;
  }>;
  confidenceLevel?: number;
}

export interface ScenarioResult {
  name: string;
  expectedValue: number;
  changePct: number;
  probability?: number;
  totalValue: number;
  forecast?: ForecastResult;
  changes?: Record<string, number>;
}

export interface ScenarioResponse {
  scenarios: ScenarioResult[];
  basePrediction: ForecastResult;
  comparison: {
    bestCase: string;
    worstCase: string;
    expectedValue: number;
    riskMetrics: {
      variance: number;
      stdDev: number;
      var95: number;
      cvar95: number;
    };
  };
  generatedAt: Date;
}

export interface FeatureImportance {
  feature: string;
  importance: number;
  direction: 'positive' | 'negative';
  rank: number;
}

export interface ModelExplanation {
  method: 'shap' | 'lime' | 'permutation' | 'integrated_gradients';
  baseValue: number;
  predictionValue: number;
  contributions: Array<{
    feature: string;
    value: number;
    contribution: number;
  }>;
}

/** A tenant-scoped predictive model definition. */
@Entity('analytics_predictive_models')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'createdById'])
export class PredictiveModel {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 255 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({
    type: 'varchar',
    length: 32,
    name: 'model_type',
  })
  type!: PredictiveModelType;

  @Column({ name: 'target_entity_type', length: 160 })
  targetEntityType!: string;

  @Column({ name: 'target_field', length: 160 })
  targetField!: string;

  @Column({ type: 'simple-json', default: '[]' })
  features!: string[];

  @Column({ type: 'simple-json', default: '{}' })
  config!: Partial<ForecastConfig>;

  @Column({ type: 'simple-json', name: 'training_config', default: '{}' })
  trainingConfig!: TrainingConfig;

  @Column({ type: 'simple-json', default: '{}' })
  metrics!: Record<string, number>;

  @Column({ type: 'varchar', length: 24, default: PredictiveModelStatus.DRAFT })
  status!: PredictiveModelStatus;

  @Column({ length: 32, default: '1.0.0' })
  version!: string;

  @Column({ type: 'simple-json', default: '[]' })
  tags!: string[];

  @Column({ name: 'trained_at', type: 'timestamptz', nullable: true })
  trainedAt?: Date | null;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError?: string | null;

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** An executed prediction produced by a model for a target entity. */
@Entity('analytics_predictions')
@Index(['organizationId'])
@Index(['organizationId', 'modelId'])
@Index(['organizationId', 'entityType', 'entityId'])
@Index(['organizationId', 'status'])
export class Prediction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'model_id', type: 'uuid' })
  modelId!: string;

  @Column({ name: 'entity_id', length: 160 })
  entityId!: string;

  @Column({ name: 'entity_type', length: 160 })
  entityType!: string;

  @Column({ name: 'prediction_type', length: 40, default: 'forecast' })
  predictionType!: string;

  @Column({ type: 'simple-json', name: 'input_data', default: '{}' })
  inputData!: Record<string, unknown>;

  @Column({ type: 'simple-json', name: 'predicted_values', default: '[]' })
  predictedValues!: number[];

  @Column({
    type: 'simple-json',
    name: 'confidence_intervals',
    default: '[]',
  })
  confidenceIntervals!: number[][];

  @Column({
    type: 'decimal',
    name: 'confidence_level',
    precision: 5,
    scale: 4,
    default: 0.95,
  })
  confidenceLevel!: number;

  @Column({ type: 'int', default: 1 })
  horizon!: number;

  @Column({ type: 'simple-json', default: '{}' })
  metrics!: Record<string, number>;

  @Column({ type: 'varchar', length: 24, default: PredictionStatus.COMPLETED })
  status!: PredictionStatus;

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** An ad-hoc analytical query executed against a dataset. */
@Entity('analytics_queries')
@Index(['organizationId'])
@Index(['organizationId', 'datasetId'])
@Index(['organizationId', 'createdById'])
export class AnalyticsQuery {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'dataset_id', type: 'uuid', nullable: true })
  datasetId!: string | null;

  @Column({ name: 'dashboard_id', type: 'uuid', nullable: true })
  dashboardId!: string | null;

  @Column({ name: 'widget_id', type: 'uuid', nullable: true })
  widgetId!: string | null;

  @Column({ length: 255, nullable: true })
  name!: string | null;

  @Column({ type: 'text', nullable: true })
  sql!: string | null;

  @Column({ type: 'simple-json', name: 'query_definition', default: '{}' })
  queryDefinition!: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  parameters!: Record<string, unknown>;

  @Column({ type: 'varchar', length: 24, default: QueryStatus.PENDING })
  status!: QueryStatus;

  @Column({ name: 'row_count', type: 'int', nullable: true })
  rowCount?: number | null;

  @Column({ name: 'rows_returned', type: 'int', default: 0 })
  rowsReturned!: number;

  @Column({ name: 'bytes_processed', type: 'bigint', default: 0 })
  bytesProcessed!: number;

  @Column({ name: 'execution_time_ms', type: 'int', default: 0 })
  executionTimeMs!: number;

  @Column({ name: 'duration_ms', type: 'int', nullable: true })
  durationMs?: number | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage?: string | null;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt?: Date | null;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt?: Date | null;

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdBy?: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** A report that is generated and delivered on a schedule. */
@Entity('analytics_scheduled_reports')
@Index(['organizationId'])
@Index(['organizationId', 'dashboardId'])
@Index(['organizationId', 'status'])
export class AnalyticsScheduledReport {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'dashboard_id', type: 'uuid', nullable: true })
  dashboardId?: string | null;

  @Column({ length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 24 })
  format!: 'pdf' | 'excel' | 'csv' | 'json' | 'html' | 'pptx' | 'png';

  @Column({ type: 'varchar', length: 24 })
  frequency!: 'minutely' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'cron';

  @Column({ length: 120, nullable: true })
  cron?: string | null;

  @Column({ length: 320 })
  recipients!: string;

  @Column({ type: 'simple-json', default: '{}' })
  filterValues!: Record<string, unknown>;

  @Column({ length: 120, nullable: true, name: 'cron_expression' })
  cronExpression?: string | null;

  @Column({ name: 'start_date', type: 'timestamptz', nullable: true })
  startDate?: Date | null;

  @Column({ name: 'end_date', type: 'timestamptz', nullable: true })
  endDate?: Date | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById?: string | null;

  @Column({ type: 'varchar', length: 24, default: 'active' })
  status!: 'active' | 'paused' | 'failed';

  @Column({ name: 'next_run_at', type: 'timestamptz', nullable: true })
  nextRunAt?: Date | null;

  @Column({ name: 'last_run_at', type: 'timestamptz', nullable: true })
  lastRunAt?: Date | null;

  @Column({ name: 'last_run_status', length: 20, nullable: true })
  lastRunStatus?: 'success' | 'failed' | null;

  @Column({ name: 'last_run_error', type: 'text', nullable: true })
  lastRunError?: string | null;

  @Column({ name: 'run_count', type: 'int', default: 0 })
  runCount!: number;

  @Column({ name: 'time_zone', length: 64, default: 'UTC' })
  timeZone!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  delivery!: {
    channels: string[];
    recipients: string[];
    format: string;
    compression: boolean;
    passwordProtected: boolean;
    includeCsvData: boolean;
  };

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only alert state-transition history. */
@Entity('analytics_alert_history')
@Index(['organizationId'])
@Index(['organizationId', 'alertId'])
export class AnalyticsAlertHistory {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'alert_id', type: 'uuid' })
  alertId!: string;

  @Column({ length: 40, nullable: true })
  fromState?: string | null;

  @Column({ length: 40, nullable: true })
  toState?: string | null;

  @Column({ type: 'simple-json', name: 'trigger_data', default: '{}' })
  triggerData!: Record<string, unknown>;

  @Column({ type: 'text', nullable: true })
  reason?: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  severity?: string | null;

  @Column({ type: 'varchar', length: 24, default: 'acknowledged' })
  status!: 'acknowledged' | 'resolved' | 'escalated';

  @Column({ name: 'acknowledged_by_id', length: 100, nullable: true })
  acknowledgedById?: string | null;

  @Column({ name: 'acknowledged_at', type: 'timestamptz', nullable: true })
  acknowledgedAt?: Date | null;

  @Column({ name: 'resolution_notes', type: 'text', nullable: true })
  resolutionNotes?: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  notificationsSent!: Array<{
    channel: string;
    recipient: string;
    sentAt: Date;
    status: 'sent' | 'failed';
  }>;


  @Column({ type: 'simple-json', default: '{}' })
  snapshot!: Record<string, unknown>;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** Dataset-to-dashboard lineage edge recorded when a widget consumes a dataset. */
@Entity('analytics_data_lineage')
@Index(['organizationId'])
@Index(['organizationId', 'upstreamType', 'upstreamId'])
@Index(['organizationId', 'downstreamType', 'downstreamId'])
export class AnalyticsDataLineage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'upstream_type', length: 40 })
  upstreamType!: 'dataset' | 'dashboard' | 'widget' | 'report' | 'model' | 'source';

  @Column({ name: 'upstream_id', type: 'uuid' })
  upstreamId!: string;

  @Column({ name: 'downstream_type', length: 40 })
  downstreamType!: 'dataset' | 'dashboard' | 'widget' | 'report' | 'model' | 'source';

  @Column({ name: 'downstream_id', type: 'uuid' })
  downstreamId!: string;

  @Column({ type: 'text', nullable: true })
  transformation?: string | null;

  @Column({ name: 'is_active', default: true })
  isActive!: boolean;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** Daily per-tenant usage rollup used for quota and billing decisions. */
@Entity('analytics_usage_analytics')
@Index(['organizationId'])
@Index(['organizationId', 'usageDate'])
@Index(['organizationId', 'usageDate', 'resourceType', 'resourceId'], { unique: true })
export class AnalyticsUsageAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'usage_date', type: Date })
  usageDate!: string;

  @Column({ name: 'resource_type', length: 40, default: 'dashboard' })
  resourceType!: 'dashboard' | 'dataset' | 'report' | 'query' | 'widget';

  @Column({ name: 'resource_id', length: 160, nullable: true })
  resourceId!: string | null;

  @Column({ name: 'user_id', length: 100, nullable: true })
  userId!: string | null;

  @Column({ type: 'int', default: 0 })
  queries!: number;

  @Column({ type: 'int', default: 0 })
  dashboards!: number;

  @Column({ type: 'int', default: 0 })
  reports!: number;

  @Column({ type: 'int', default: 0 })
  alerts!: number;

  @Column({ name: 'active_users', type: 'int', default: 0 })
  activeUsers!: number;

  @Column({ name: 'view_count', type: 'int', default: 0 })
  viewCount!: number;

  @Column({ name: 'query_count', type: 'int', default: 0 })
  queryCount!: number;

  @Column({ name: 'total_execution_time_ms', type: 'int', default: 0 })
  totalExecutionTimeMs!: number;

  @Column({ name: 'total_bytes_processed', type: 'bigint', default: 0 })
  totalBytesProcessed!: number;

  @Column({ name: 'error_count', type: 'int', default: 0 })
  errorCount!: number;

  @Column({ name: 'rows_scanned', type: 'bigint', default: 0 })
  rowsScanned!: number;

  @Column({ name: 'bytes_scanned', type: 'bigint', default: 0 })
  bytesScanned!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** A user-authored note pinned to a dashboard or widget. */
@Entity('analytics_annotations')
@Index(['organizationId'])
@Index(['organizationId', 'dashboardId'])
export class AnalyticsAnnotation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'dashboard_id', type: 'uuid', nullable: true })
  dashboardId!: string | null;

  @Column({ name: 'widget_id', type: 'uuid', nullable: true })
  widgetId!: string | null;

  @Column({ name: 'target_type', length: 40, default: 'dashboard' })
  targetType!: 'dashboard' | 'widget' | 'dataset' | 'report';

  @Column({ name: 'target_id', type: 'uuid', nullable: true })
  targetId!: string | null;

  @Column({ type: Date, nullable: true })
  date?: string | null;

  @Column({ type: 'text' })
  text!: string;

  @Column({ type: 'text', nullable: true })
  content?: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  position!: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  context!: Record<string, unknown>;

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdBy?: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById?: string | null;


  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** An immutable dashboard revision, enabling version restore. */
@Entity('analytics_dashboard_versions')
@Index(['organizationId'])
@Index(['organizationId', 'dashboardId'])
export class AnalyticsDashboardVersion {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'dashboard_id', type: 'uuid' })
  dashboardId!: string;

  @Column({ type: 'int' })
  version!: number;

  @Column({ type: 'simple-json', default: '{}' })
  definition!: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  ui!: Record<string, unknown>;

  @Column({ length: 255, nullable: true })
  label?: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  layout!: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  widgets!: Array<Record<string, any>>;

  @Column({ type: 'simple-json', name: 'global_filters', default: '[]' })
  globalFilters!: Array<Record<string, any>>;

  @Column({ length: 255, nullable: true })
  changelog?: string | null;

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}


/** Widget rendering styles understood by the dashboard renderer. */
export enum VisualizationType {
  LINE_CHART = 'line_chart',
  BAR_CHART = 'bar_chart',
  AREA_CHART = 'area_chart',
  PIE_CHART = 'pie_chart',
  SCATTER_PLOT = 'scatter_plot',
  HEATMAP = 'heatmap',
  TREEMAP = 'treemap',
  FUNNEL = 'funnel',
  GAUGE = 'gauge',
  KPI_CARD = 'kpi_card',
  TABLE = 'table',
  PIVOT_TABLE = 'pivot_table',
  TEXT = 'text',
  IMAGE = 'image',
  IFRAME = 'iframe',
  MAP = 'map',
}
