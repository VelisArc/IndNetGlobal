import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsObject, IsNumber } from 'class-validator';

export enum DataSourceType {
  DATABASE = 'database',
  API = 'api',
  FILE = 'file',
  STREAM = 'stream',
  EVENT = 'event',
  MANUAL = 'manual',
  WEBHOOK = 'webhook',
  SCHEDULED = 'scheduled',
}

export enum MetricType {
  COUNTER = 'counter',
  GAUGE = 'gauge',
  HISTOGRAM = 'histogram',
  SUMMARY = 'summary',
  RATE = 'rate',
  PERCENTAGE = 'percentage',
}

export enum AggregationType {
  SUM = 'sum',
  AVG = 'avg',
  MIN = 'min',
  MAX = 'max',
  COUNT = 'count',
  COUNT_DISTINCT = 'count_distinct',
  PERCENTILE_50 = 'percentile_50',
  PERCENTILE_90 = 'percentile_90',
  PERCENTILE_95 = 'percentile_95',
  PERCENTILE_99 = 'percentile_99',
  STDDEV = 'stddev',
  VARIANCE = 'variance',
  FIRST = 'first',
  LAST = 'last',
}

export enum TimeGranularity {
  SECOND = 'second',
  MINUTE = 'minute',
  HOUR = 'hour',
  DAY = 'day',
  WEEK = 'week',
  MONTH = 'month',
  QUARTER = 'quarter',
  YEAR = 'year',
}

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

export enum AlertStatus {
  ACTIVE = 'active',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
}

export enum DataSourceStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  SYNCING = 'syncing',
}

export enum DashboardStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
}

export enum WidgetType {
  LINE_CHART = 'line_chart',
  BAR_CHART = 'bar_chart',
  AREA_CHART = 'area_chart',
  PIE_CHART = 'pie_chart',
  DONUT_CHART = 'donut_chart',
  GAUGE = 'gauge',
  KPI = 'kpi',
  TABLE = 'table',
  HEATMAP = 'heatmap',
  SCATTER_PLOT = 'scatter_plot',
  FUNNEL = 'funnel',
  SANKEY = 'sankey',
  TREEMAP = 'treemap',
  GEO_MAP = 'geo_map',
  TEXT = 'text',
  MARKDOWN = 'markdown',
  IFRAME = 'iframe',
}

export enum AlertConditionType {
  THRESHOLD = 'threshold',
  ANOMALY = 'anomaly',
  RATE_OF_CHANGE = 'rate_of_change',
  MISSING_DATA = 'missing_data',
  CUSTOM = 'custom',
}

export enum AlertRuleStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
}

export enum SharePermission {
  VIEW = 'view',
  EDIT = 'edit',
  ADMIN = 'admin',
}

export enum ReportStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  ARCHIVED = 'archived',
}

export enum ReportExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum QueryStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum LineageType {
  DIRECT = 'direct',
  TRANSFORMED = 'transformed',
  AGGREGATED = 'aggregated',
  DERIVED = 'derived',
  COPIED = 'copied',
}

export enum AnomalyType {
  SPIKE = 'spike',
  DROP = 'drop',
  TREND_CHANGE = 'trend_change',
  SEASONALITY_BREAK = 'seasonality_break',
  OUTLIER = 'outlier',
  LEVEL_SHIFT = 'level_shift',
}

export enum MLModelType {
  FORECASTING = 'forecasting',
  ANOMALY_DETECTION = 'anomaly_detection',
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  CLUSTERING = 'clustering',
  RECOMMENDATION = 'recommendation',
  NLP = 'nlp',
  CUSTOM = 'custom',
}

export enum MLModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  TRAINED = 'trained',
  DEPLOYED = 'deployed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export enum ExportFormat {
  CSV = 'csv',
  JSON = 'json',
  PARQUET = 'parquet',
  EXCEL = 'excel',
  PDF = 'pdf',
}

export enum ExportStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  EXPIRED = 'expired',
}

@Entity('analytics_data_sources')
@Index('IDX_analytics_data_sources_organization_id_type', ['organizationId', 'type'])
@Index('IDX_analytics_data_sources_organization_id_status', ['organizationId', 'status'])
export class DataSourceEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DataSourceType })
  @Column({ type: 'simple-enum', enum: DataSourceType })
  @IsEnum(DataSourceType)
  type: DataSourceType;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: DataSourceStatus, default: DataSourceStatus.INACTIVE })
  @IsEnum(DataSourceStatus)
  status: DataSourceStatus;

  @ApiProperty()
  @Column({ type: 'simple-json' })
  @IsObject()
  configuration: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  credentials?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  syncIntervalMinutes: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  lastSyncedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  nextSyncAt?: Date;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  lastSyncResult?: Record<string, any>;

  @ApiProperty()
  @Column({ name: 'sync_error_count', default: 0 })
  syncErrorCount: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  lastError?: string;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  createdById?: string;

  @OneToMany(() => MetricEntity, (metric) => metric.dataSource)
  metrics: MetricEntity[];
}

@Entity('analytics_metrics')
@Index('IDX_analytics_metrics_organization_id_name', ['organizationId', 'name'])
@Index('IDX_analytics_metrics_data_source_id_name', ['dataSourceId', 'name'])
@Index('IDX_analytics_metrics_organization_id_type', ['organizationId', 'type'])
export class MetricEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  dataSourceId?: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: MetricType })
  @Column({ type: 'simple-enum', enum: MetricType })
  @IsEnum(MetricType)
  type: MetricType;

  @ApiProperty()
  @Column()
  @IsString()
  unit: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  definition?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  query?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  dimensions?: Record<string, any>;

  @ApiProperty()
  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @ApiProperty()
  @Column({ name: 'is_system', default: false })
  isSystem: boolean;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => DataSourceEntity, (ds) => ds.metrics)
  @JoinColumn({ name: 'data_source_id' })
  dataSource: DataSourceEntity;

  @OneToMany(() => MetricValueEntity, (value) => value.metric)
  values: MetricValueEntity[];

  @OneToMany(() => AlertRuleEntity, (rule) => rule.metric)
  alertRules: AlertRuleEntity[];
}

@Entity('analytics_metric_values')
@Index('IDX_analytics_metric_values_metric_id_timestamp', ['metricId', 'timestamp'])
@Index('IDX_analytics_metric_values_organization_id_timestamp', ['organizationId', 'timestamp'])
@Index('IDX_analytics_metric_values_metric_id_dimension_hash', ['metricId', 'dimensionHash'])
export class MetricValueEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'metric_id' })
  metricId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ type: 'decimal', precision: 20, scale: 6 })
  @IsNumber()
  value: number;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  dimensions?: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  dimensionHash?: string;

  @ApiProperty()
  @Column({ name: 'timestamp', type: Date })
  timestamp: Date;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: TimeGranularity, default: TimeGranularity.MINUTE })
  @IsEnum(TimeGranularity)
  granularity: TimeGranularity;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => MetricEntity, (metric) => metric.values)
  @JoinColumn({ name: 'metric_id' })
  metric: MetricEntity;
}

@Entity('analytics_alert_rules')
@Index('IDX_analytics_alert_rules_organization_id_status', ['organizationId', 'status'])
@Index('IDX_analytics_alert_rules_metric_id_status', ['metricId', 'status'])
export class AlertRuleEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ name: 'metric_id' })
  metricId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: AlertSeverity })
  @Column({ type: 'simple-enum', enum: AlertSeverity })
  @IsEnum(AlertSeverity)
  severity: AlertSeverity;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: AlertConditionType })
  @IsEnum(AlertConditionType)
  conditionType: AlertConditionType;

  @ApiProperty()
  @Column({ type: 'simple-json' })
  @IsObject()
  condition: Record<string, any>;

  @ApiProperty()
  @Column({ name: 'evaluation_window_minutes', default: 1 })
  evaluationWindowMinutes: number;

  @ApiProperty()
  @Column({ name: 'trigger_threshold', default: 1 })
  triggerThreshold: number;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: AlertRuleStatus, default: AlertRuleStatus.ACTIVE })
  @IsEnum(AlertRuleStatus)
  status: AlertRuleStatus;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  notificationChannels?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  lastEvaluatedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  lastTriggeredAt?: Date;

  @ApiProperty()
  @Column({ name: 'trigger_count', default: 0 })
  triggerCount: number;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => MetricEntity, (metric) => metric.alertRules)
  @JoinColumn({ name: 'metric_id' })
  metric: MetricEntity;

  @OneToMany(() => AlertEntity, (alert) => alert.rule)
  alerts: AlertEntity[];
}

export enum AlertRuleType {
  THRESHOLD = 'threshold',
  ANOMALY = 'anomaly',
  RATE_OF_CHANGE = 'rate_of_change',
  MISSING_DATA = 'missing_data',
  CUSTOM = 'custom',
}

@Entity('analytics_alerts')
@Index('IDX_analytics_alerts_organization_id_status', ['organizationId', 'status'])
@Index('IDX_analytics_alerts_rule_id_status', ['ruleId', 'status'])
@Index('IDX_analytics_alerts_metric_id_status', ['metricId', 'status'])
@Index('IDX_analytics_alerts_organization_id_created_at', ['organizationId', 'createdAt'])
export class AlertEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ name: 'rule_id' })
  ruleId: string;

  @ApiProperty()
  @Column({ name: 'metric_id' })
  metricId: string;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: AlertSeverity })
  @IsEnum(AlertSeverity)
  severity: AlertSeverity;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: AlertStatus, default: AlertStatus.ACTIVE })
  @IsEnum(AlertStatus)
  status: AlertStatus;

  @ApiProperty()
  @Column()
  @IsString()
  title: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  message?: string;

  @ApiProperty()
  @Column({ type: 'decimal', precision: 20, scale: 6 })
  @IsNumber()
  currentValue: number;

  @ApiProperty()
  @Column({ type: 'decimal', precision: 20, scale: 6, nullable: true })
  @IsOptional()
  @IsNumber()
  thresholdValue?: number;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  acknowledgedById?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  acknowledgedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  resolvedById?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  resolvedAt?: Date;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  resolutionNotes?: Record<string, any>;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => AlertRuleEntity, (rule) => rule.alerts)
  @JoinColumn({ name: 'rule_id' })
  rule: AlertRuleEntity;
}

@Entity('rt_analytics_dashboards')
@Index('IDX_analytics_dashboards_organization_id_status', ['organizationId', 'status'])
@Index('IDX_analytics_dashboards_organization_id_created_by_id', ['organizationId', 'createdById'])
export class DashboardEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DashboardStatus })
  @Column({ type: 'simple-enum', enum: DashboardStatus, default: DashboardStatus.DRAFT })
  @IsEnum(DashboardStatus)
  status: DashboardStatus;

  @ApiProperty()
  @Column({ type: 'simple-json' })
  @IsObject()
  layout: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @ApiProperty()
  @Column({ name: 'view_count', default: 0 })
  viewCount: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  lastViewedAt?: Date;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  createdById?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  updatedById?: string;

  @OneToMany(() => DashboardWidgetEntity, (widget) => widget.dashboard)
  widgets: DashboardWidgetEntity[];

  @OneToMany(() => DashboardShareEntity, (share) => share.dashboard)
  shares: DashboardShareEntity[];
}

@Entity('analytics_dashboard_widgets')
@Index('IDX_analytics_dashboard_widgets_dashboard_id_order', ['dashboardId', 'order'])
export class DashboardWidgetEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'dashboard_id' })
  dashboardId: string;

  @ApiProperty()
  @Column()
  @IsString()
  title: string;

  @ApiProperty({ enum: WidgetType })
  @Column({ type: 'simple-enum', enum: WidgetType })
  @IsEnum(WidgetType)
  type: WidgetType;

  @ApiProperty()
  @Column({ type: 'simple-json' })
  @IsObject()
  configuration: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  query?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  visualization?: Record<string, any>;

  @ApiProperty()
  @Column({ name: 'order', default: 0 })
  order: number;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  size?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  position?: Record<string, any>;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => DashboardEntity, (dashboard) => dashboard.widgets)
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: DashboardEntity;
}

@Entity('analytics_dashboard_shares')
@Index('IDX_analytics_dashboard_shares_dashboard_id_shared_with_id', ['dashboardId', 'sharedWithId'])
export class DashboardShareEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'dashboard_id' })
  dashboardId: string;

  @ApiProperty()
  @Column({ name: 'shared_with_id' })
  sharedWithId: string;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: SharePermission, default: SharePermission.VIEW })
  @IsEnum(SharePermission)
  permission: SharePermission;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  expiresAt?: Date;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => DashboardEntity, (dashboard) => dashboard.shares)
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: DashboardEntity;
}


@Entity('rt_analytics_reports')
@Index('IDX_analytics_reports_organization_id_status', ['organizationId', 'status'])
@Index('IDX_analytics_reports_organization_id_schedule', ['organizationId', 'schedule'])
export class ReportEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: ReportStatus, default: ReportStatus.DRAFT })
  @IsEnum(ReportStatus)
  status: ReportStatus;

  @ApiProperty()
  @Column({ type: 'simple-json' })
  @IsObject()
  definition: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  schedule?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  scheduleConfig?: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  lastGeneratedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  nextGenerationAt?: Date;

  @ApiProperty()
  @Column({ name: 'generation_count', default: 0 })
  generationCount: number;

  @ApiProperty()
  @Column({ name: 'failure_count', default: 0 })
  failureCount: number;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  createdById?: string;

  @OneToMany(() => ReportExecutionEntity, (execution) => execution.report)
  executions: ReportExecutionEntity[];
}


@Entity('analytics_report_executions')
@Index('IDX_analytics_report_executions_report_id_status', ['reportId', 'status'])
@Index('IDX_analytics_report_executions_organization_id_created_at', ['organizationId', 'createdAt'])
export class ReportExecutionEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'report_id' })
  reportId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: ReportExecutionStatus, default: ReportExecutionStatus.PENDING })
  @IsEnum(ReportExecutionStatus)
  status: ReportExecutionStatus;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  result?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  error?: Record<string, any>;

  @ApiProperty()
  @Column({ name: 'execution_time_ms', type: 'decimal', precision: 10, scale: 4, default: 0 })
  executionTimeMs: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  startedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  completedAt?: Date;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => ReportEntity, (report) => report.executions)
  @JoinColumn({ name: 'report_id' })
  report: ReportEntity;
}


@Entity('analytics_queries')
@Index('IDX_analytics_queries_organization_id_created_at', ['organizationId', 'createdAt'])
@Index('IDX_analytics_queries_organization_id_status', ['organizationId', 'status'])
export class QueryEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'text' })
  @IsString()
  query: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: QueryStatus, default: QueryStatus.PENDING })
  @IsEnum(QueryStatus)
  status: QueryStatus;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  result?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  error?: Record<string, any>;

  @ApiProperty()
  @Column({ name: 'execution_time_ms', type: 'decimal', precision: 10, scale: 4, default: 0 })
  executionTimeMs: number;

  @ApiProperty()
  @Column({ name: 'rows_returned', default: 0 })
  rowsReturned: number;

  @ApiProperty()
  @Column({ name: 'bytes_processed', default: 0 })
  bytesProcessed: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  startedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  completedAt?: Date;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  createdById?: string;
}


@Entity('analytics_data_lineage')
@Index('IDX_analytics_data_lineage_organization_id_source_entity_id', ['organizationId', 'sourceEntityId'])
@Index('IDX_analytics_data_lineage_organization_id_target_entity_id', ['organizationId', 'targetEntityId'])
export class DataLineageEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ name: 'source_entity_id' })
  sourceEntityId: string;

  @ApiProperty()
  @Column({ name: 'source_entity_type' })
  sourceEntityType: string;

  @ApiProperty()
  @Column({ name: 'target_entity_id' })
  targetEntityId: string;

  @ApiProperty()
  @Column({ name: 'target_entity_type' })
  targetEntityType: string;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: LineageType })
  @IsEnum(LineageType)
  type: LineageType;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  transformation?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}


@Entity('analytics_anomalies')
@Index('IDX_analytics_anomalies_organization_id_detected_at', ['organizationId', 'detectedAt'])
@Index('IDX_analytics_anomalies_metric_id_detected_at', ['metricId', 'detectedAt'])
export class AnomalyEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ name: 'metric_id' })
  metricId: string;

  @ApiProperty()
  @Column({ name: 'detected_at', type: Date })
  detectedAt: Date;

  @ApiProperty()
  @Column({ type: 'decimal', precision: 20, scale: 6 })
  @IsNumber()
  expectedValue: number;

  @ApiProperty()
  @Column({ type: 'decimal', precision: 20, scale: 6 })
  @IsNumber()
  actualValue: number;

  @ApiProperty()
  @Column({ type: 'decimal', precision: 10, scale: 4 })
  @IsNumber()
  deviationScore: number;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: AnomalyType })
  @IsEnum(AnomalyType)
  type: AnomalyType;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}


@Entity('analytics_ml_models')
@Index('IDX_analytics_ml_models_organization_id_status', ['organizationId', 'status'])
export class MLModelEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: MLModelType })
  @IsEnum(MLModelType)
  type: MLModelType;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: MLModelStatus, default: MLModelStatus.DRAFT })
  @IsEnum(MLModelStatus)
  status: MLModelStatus;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  trainingConfig?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metrics?: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  modelPath?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  version?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  trainedAt?: Date;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  createdById?: string;
}



@Entity('analytics_exports')
@Index('IDX_analytics_exports_organization_id_created_at', ['organizationId', 'createdAt'])
@Index('IDX_analytics_exports_organization_id_status', ['organizationId', 'status'])
export class ExportEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: ExportFormat })
  @IsEnum(ExportFormat)
  format: ExportFormat;

  @ApiProperty()
  @Column({ type: 'simple-json' })
  @IsObject()
  query: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: ExportStatus, default: ExportStatus.PENDING })
  @IsEnum(ExportStatus)
  status: ExportStatus;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  result?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  error?: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  fileUrl?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  expiresAt?: Date;

  @ApiProperty()
  @Column({ name: 'execution_time_ms', type: 'decimal', precision: 10, scale: 4, default: 0 })
  executionTimeMs: number;

  @ApiProperty()
  @Column({ name: 'rows_exported', default: 0 })
  rowsExported: number;

  @ApiProperty()
  @Column({ name: 'file_size_bytes', default: 0 })
  fileSizeBytes: number;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  createdById?: string;
}

