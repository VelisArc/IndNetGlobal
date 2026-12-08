import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum DashboardType {
  OPERATIONAL = 'operational',
  STRATEGIC = 'strategic',
  TACTICAL = 'tactical',
  EXECUTIVE = 'executive',
  REAL_TIME = 'real_time',
  CUSTOM = 'custom',
}

export enum WidgetType {
  LINE_CHART = 'line_chart',
  BAR_CHART = 'bar_chart',
  PIE_CHART = 'pie_chart',
  AREA_CHART = 'area_chart',
  SCATTER_PLOT = 'scatter_plot',
  HEATMAP = 'heatmap',
  GAUGE = 'gauge',
  KPI_CARD = 'kpi_card',
  TABLE = 'table',
  MAP = 'map',
  FUNNEL = 'funnel',
  SANKEY = 'sankey',
  TREEMAP = 'treemap',
  TEXT = 'text',
  MARKDOWN = 'markdown',
  IFRAME = 'iframe',
  CUSTOM = 'custom',
}

export enum DataSourceType {
  POSTGRESQL = 'postgresql',
  MYSQL = 'mysql',
  MONGODB = 'mongodb',
  ELASTICSEARCH = 'elasticsearch',
  INFLUXDB = 'influxdb',
  PROMETHEUS = 'prometheus',
  CLICKHOUSE = 'clickhouse',
  SNOWFLAKE = 'snowflake',
  BIGQUERY = 'bigquery',
  REDSHIFT = 'redshift',
  API = 'api',
  KAFKA = 'kafka',
  WEBSOCKET = 'websocket',
  CUSTOM = 'custom',
}

export enum RefreshInterval {
  REAL_TIME = 'real_time',
  SECONDS_5 = '5s',
  SECONDS_10 = '10s',
  SECONDS_30 = '30s',
  MINUTE_1 = '1m',
  MINUTE_5 = '5m',
  MINUTE_15 = '15m',
  HOUR_1 = '1h',
  HOUR_6 = '6h',
  DAY_1 = '1d',
  MANUAL = 'manual',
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

@Entity('analytics_dashboards')
@Index(['organizationId', 'type'])
@Index(['organizationId', 'status'])
@Index(['createdById'])
@Index(['isPublic'])
export class AnalyticsDashboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DashboardType,
    default: DashboardType.OPERATIONAL,
  })
  type: DashboardType;

  @Column({ type: 'jsonb', nullable: true })
  layout: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  theme: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ type: 'boolean', default: false })
  isFavorite: boolean;

  @Column({ type: 'int', default: 0 })
  viewCount: number;

  @Column({ type: 'int', default: 0 })
  shareCount: number;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  templateId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => DashboardWidget, (widget) => widget.dashboard)
  widgets: DashboardWidget[];

  @OneToMany(() => DashboardShare, (share) => share.dashboard)
  shares: DashboardShare[];

  @OneToMany(() => DashboardSnapshot, (snapshot) => snapshot.dashboard)
  snapshots: DashboardSnapshot[];
}

@Entity('dashboard_widgets')
@Index(['dashboardId', 'position'])
@Index(['dataSourceId'])
export class DashboardWidget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, (dashboard) => dashboard.widgets, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: WidgetType,
  })
  type: WidgetType;

  @Column({ type: 'jsonb', nullable: true })
  visualizationConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  queryConfig: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  dataSourceId: string;

  @ManyToOne(() => DataSource, (ds) => ds.widgets, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'data_source_id' })
  dataSource: DataSource;

  @Column({ type: 'jsonb', nullable: true })
  transformConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  displayConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  drillDownConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  alertConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  cacheConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  position: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  zIndex: number;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'boolean', default: false })
  isFullWidth: boolean;

  @Column({ type: 'int', default: 300 })
  refreshIntervalMs: number;

  @Column({ type: 'timestamp', nullable: true })
  lastRefreshedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  lastData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  lastError: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => WidgetDataSnapshot, (snapshot) => snapshot.widget)
  dataSnapshots: WidgetDataSnapshot[];
}

@Entity('data_sources')
@Index(['organizationId', 'type'])
@Index(['organizationId', 'status'])
export class DataSource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DataSourceType,
  })
  type: DataSourceType;

  @Column({ type: 'jsonb', nullable: true })
  connectionConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  credentials: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sslConfig: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['active', 'inactive', 'error', 'testing'],
    default: 'inactive',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  schema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 30000 })
  queryTimeoutMs: number;

  @Column({ type: 'int', default: 100 })
  maxConnections: number;

  @Column({ type: 'boolean', default: false })
  readOnly: boolean;

  @Column({ type: 'timestamp', nullable: true })
  lastTestedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  lastTestResult: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => DashboardWidget, (widget) => widget.dataSource)
  widgets: DashboardWidget[];

  @OneToMany(() => DataSourceQuery, (query) => query.dataSource)
  queries: DataSourceQuery[];
}

@Entity('data_source_queries')
@Index(['dataSourceId', 'status'])
export class DataSourceQuery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  dataSourceId: string;

  @ManyToOne(() => DataSource, (ds) => ds.queries, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'data_source_id' })
  dataSource: DataSource;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text' })
  query: string;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  resultSchema: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['draft', 'active', 'deprecated'],
    default: 'draft',
  })
  status: string;

  @Column({ type: 'int', default: 0 })
  executionCount: number;

  @Column({ type: 'int', default: 0 })
  errorCount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avgExecutionTimeMs: number;

  @Column({ type: 'timestamp', nullable: true })
  lastExecutedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  lastResult: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('dashboard_shares')
@Index(['dashboardId', 'sharedWithUserId'], { unique: true })
@Index(['dashboardId', 'sharedWithOrganizationId'])
export class DashboardShare {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, (dashboard) => dashboard.shares, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ type: 'uuid', nullable: true })
  sharedWithUserId: string;

  @Column({ type: 'uuid', nullable: true })
  sharedWithOrganizationId: string;

  @Column({ type: 'uuid', nullable: true })
  sharedWithGroupId: string;

  @Column({
    type: 'enum',
    enum: ['view', 'edit', 'admin'],
    default: 'view',
  })
  permission: string;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @Column({ type: 'uuid' })
  sharedById: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('dashboard_snapshots')
@Index(['dashboardId', 'createdAt'])
export class DashboardSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, (dashboard) => dashboard.snapshots, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  layout: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  widgetData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @Column({ type: 'uuid' })
  createdById: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('widget_data_snapshots')
@Index(['widgetId', 'createdAt'])
export class WidgetDataSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  widgetId: string;

  @ManyToOne(() => DashboardWidget, (widget) => widget.dataSnapshots, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'widget_id' })
  widget: DashboardWidget;

  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('analytics_alerts')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'severity'])
@Index(['widgetId', 'status'])
export class AnalyticsAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  widgetId: string;

  @ManyToOne(() => DashboardWidget, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'widget_id' })
  widget: DashboardWidget;

  @Column({ type: 'uuid', nullable: true })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  condition: Record<string, any>;

  @Column({
    type: 'enum',
    enum: AlertSeverity,
    default: AlertSeverity.WARNING,
  })
  severity: AlertSeverity;

  @Column({
    type: 'enum',
    enum: AlertStatus,
    default: AlertStatus.ACTIVE,
  })
  status: AlertStatus;

  @Column({ type: 'jsonb', nullable: true })
  currentValue: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  threshold: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  triggeredAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  acknowledgedById: string;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  resolvedById: string;

  @Column({ type: 'int', default: 0 })
  notificationCount: number;

  @Column({ type: 'timestamp', nullable: true })
  lastNotifiedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('analytics_report_schedules')
@Index(['organizationId', 'status'])
@Index(['dashboardId'])
export class AnalyticsReportSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['pdf', 'png', 'csv', 'json', 'html'],
    default: 'pdf',
  })
  format: string;

  @Column({ type: 'jsonb', nullable: true })
  deliveryConfig: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['once', 'daily', 'weekly', 'monthly', 'quarterly', 'cron'],
    default: 'daily',
  })
  frequency: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  cronExpression: string;

  @Column({ type: 'timestamp', nullable: true })
  nextRunAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastRunAt: Date;

  @Column({
    type: 'enum',
    enum: ['active', 'paused', 'completed', 'failed'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('analytics_exports')
@Index(['organizationId', 'status'])
@Index(['dashboardId'])
export class AnalyticsExport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['pdf', 'png', 'csv', 'json', 'html', 'xlsx'],
    default: 'pdf',
  })
  format: string;

  @Column({
    type: 'enum',
    enum: ['pending', 'processing', 'completed', 'failed'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  downloadUrl: string;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  error: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('analytics_annotations')
@Index(['organizationId', 'createdAt'])
@Index(['dashboardId', 'timeRange'])
export class AnalyticsAnnotation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ type: 'uuid', nullable: true })
  widgetId: string;

  @ManyToOne(() => DashboardWidget, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'widget_id' })
  widget: DashboardWidget;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  timeRange: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}