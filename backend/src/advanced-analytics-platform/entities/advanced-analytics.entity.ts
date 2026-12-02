import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';

// Canonical entity/enum shapes live in the per-entity sibling files. They are
// imported (not re-declared) so each table maps to exactly one entity.
import { AnalyticsDataSource, DataSourceType, DataSourceStatus } from './analytics-datasource.entity';
import { AnalyticsDashboard, DashboardStatus, DashboardType } from './analytics-dashboard.entity';
import { AnalyticsReport, ReportFormat, ReportType, ReportStatus } from './analytics-report.entity';
import { AnalyticsReportSchedule, ScheduleFrequency } from './analytics-report-schedule.entity';
import { AnalyticsWidget } from './analytics-widget.entity';
import { AnalyticsMetric } from './analytics-metric.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

// Predictive analytics (model registry + prediction ledger) lives in the
// intelligence entity file; it is re-exported here so the predictive service and
// controller can keep importing from the historical barrel path.
// export type is required for the pure TypeScript interfaces under
// isolatedModules; the classes/enums are runtime values and re-export directly.
export {
  PredictiveModel,
  PredictiveModelType,
  PredictiveModelStatus,
  Prediction,
  PredictionStatus,
} from './analytics-intelligence.entity';
export type {
  ForecastConfig,
  TrainingConfig,
  ForecastResult,
  AnomalyDetectionConfig,
  AnomalyResult,
  ScenarioAnalysisConfig,
  ScenarioResult,
  FeatureImportance,
  ModelExplanation,
} from './analytics-intelligence.entity';

export enum DatasetType {
  TABLE = 'table',
  VIEW = 'view',
  QUERY = 'query',
  FILE = 'file',
  API = 'api',
  STREAM = 'stream',
  CUBE = 'cube',
  VIRTUAL = 'virtual',
}


export enum ChartType {
  BAR = 'bar',
  LINE = 'line',
  AREA = 'area',
  SCATTER = 'scatter',
  PIE = 'pie',
  DONUT = 'donut',
  HEATMAP = 'heatmap',
  TREEMAP = 'treemap',
  SUNBURST = 'sunburst',
  FUNNEL = 'funnel',
  GAUGE = 'gauge',
  KPI = 'kpi',
  TABLE = 'table',
  PIVOT = 'pivot',
  MAP = 'map',
  CHOROPLETH = 'choropleth',
  SANKEY = 'sankey',
  WATERFALL = 'waterfall',
  BULLET = 'bullet',
  SPARKLINE = 'sparkline',
  CANDLESTICK = 'candlestick',
  OHLC = 'ohlc',
  BOX_PLOT = 'box_plot',
  VIOLIN = 'violin',
  HISTOGRAM = 'histogram',
  DENSITY = 'density',
  REGRESSION = 'regression',
  CUSTOM = 'custom',
}


export enum SharingPermission {
  VIEW = 'view',
  EDIT = 'edit',
  ADMIN = 'admin',
  EMBED = 'embed',
}

export enum AlertCondition {
  GREATER_THAN = 'greater_than',
  LESS_THAN = 'less_than',
  EQUALS = 'equals',
  NOT_EQUALS = 'not_equals',
  BETWEEN = 'between',
  OUTSIDE_RANGE = 'outside_range',
  CHANGE_GT = 'change_greater_than',
  CHANGE_LT = 'change_less_than',
  ANOMALY = 'anomaly',
  TREND_UP = 'trend_up',
  TREND_DOWN = 'trend_down',
  NO_DATA = 'no_data',
  CUSTOM = 'custom',
  PERCENTAGE_CHANGE = 'percentage_change',
  ANOMALY_DETECTED = 'anomaly_detected',
  TREND_CHANGE = 'trend_change',
}

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
}




@Entity('analytics_datasets')
@Index('IDX_analytics_datasets_org_source', ['organizationId', 'dataSourceId'])
@Index('IDX_analytics_datasets_type', ['type'])
@Index('IDX_analytics_datasets_status', ['status'])
export class AnalyticsDataset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'data_source_id', type: 'uuid' })
  dataSourceId: string;

  @ManyToOne(() => AnalyticsDataSource, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'data_source_id' })
  dataSource: AnalyticsDataSource;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  type: string;

  @Column({ type: 'simple-json', default: '{}' })
  schema: {
    fields: Array<{
      name: string;
      label: string;
      type: 'string' | 'number' | 'boolean' | 'date' | 'datetime' | 'time' | 'timestamp' | 'json' | 'array' | 'object' | 'geography' | 'geometry';
      nullable: boolean;
      primaryKey: boolean;
      unique: boolean;
      defaultValue: any;
      description: string;
      tags: string[];
      semanticType: 'dimension' | 'measure' | 'identifier' | 'temporal' | 'geographic' | 'currency' | 'percentage' | 'ratio' | 'unknown';
      aggregation: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'count_distinct' | 'median' | 'stddev' | 'variance' | 'first' | 'last' | 'none';
      format: string;
      validation: Record<string, any>;
      uiHints: {
        visible: boolean;
        sortable: boolean;
        filterable: boolean;
        groupable: boolean;
        drillable: boolean;
        displayType: 'text' | 'number' | 'currency' | 'percentage' | 'date' | 'datetime' | 'duration' | 'link' | 'image' | 'icon' | 'badge' | 'progress' | 'sparkline';
        colorPalette: string | null;
        conditionalFormatting: Array<{
          condition: string;
          format: Record<string, any>;
        }>;
      };
    }>;
    primaryKeys: string[];
    foreignKeys: Array<{
      fields: string[];
      referencedDataset: string;
      referencedFields: string[];
    }>;
    indexes: Array<{
      name: string;
      fields: string[];
      type: 'btree' | 'hash' | 'gin' | 'gist' | 'brin';
    }>;
    partitioning: {
      enabled: boolean;
      type: 'range' | 'list' | 'hash' | 'composite';
      fields: string[];
      partitions: Array<{
        name: string;
        expression: string;
      }>;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  source: {
    query: string | null;
    table: string | null;
    view: string | null;
    filePath: string | null;
    apiEndpoint: string | null;
    refreshStrategy: 'manual' | 'scheduled' | 'incremental' | 'realtime' | 'cdc';
    refreshSchedule: string | null;
    incrementalField: string | null;
    watermarkField: string | null;
    lookbackWindow: string | null;
    partitionFilter: Record<string, any> | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  transformations: Array<{
    id: string;
    name: string;
    type: 'filter' | 'select' | 'rename' | 'cast' | 'calculate' | 'aggregate' | 'join' | 'union' | 'pivot' | 'unpivot' | 'window' | 'script' | 'custom';
    config: Record<string, any>;
    enabled: boolean;
    order: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  quality: {
    checks: Array<{
      id: string;
      name: string;
      type: 'completeness' | 'uniqueness' | 'validity' | 'consistency' | 'accuracy' | 'timeliness' | 'custom';
      field: string | null;
      condition: string;
      threshold: number;
      severity: 'info' | 'warning' | 'error';
      schedule: string | null;
    }>;
    lastRunAt: string | null;
    lastResults: Array<{
      checkId: string;
      passed: boolean;
      value: number;
      threshold: number;
      details: Record<string, any>;
    }>;
    score: number;
    profile: {
      rowCount: number;
      columnCount: number;
      sizeBytes: number;
      nullPercentages: Record<string, number>;
      distinctCounts: Record<string, number>;
      minMax: Record<string, { min: any; max: any }>;
      topValues: Record<string, Array<{ value: any; count: number }>>;
      histogram: Record<string, Array<{ bucket: string; count: number }>>;
      correlations: Record<string, Record<string, number>>;
    } | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  lineage: {
    upstream: Array<{
      datasetId: string;
      type: 'direct' | 'indirect';
      transformations: string[];
    }>;
    downstream: Array<{
      datasetId: string;
      type: 'direct' | 'indirect';
      consumers: string[];
    }>;
    columnLineage: Record<string, Array<{
      sourceDataset: string;
      sourceField: string;
      transformations: string[];
    }>>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  access: {
    roles: Array<{
      role: string;
      permissions: string[];
      rowLevelSecurity: Record<string, any> | null;
      columnLevelSecurity: string[] | null;
    }>;
    public: boolean;
    shareable: boolean;
    embeddable: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  caching: {
    enabled: boolean;
    strategy: 'full' | 'partial' | 'query_result' | 'materialized_view';
    ttlSeconds: number;
    maxSizeMB: number;
    warmingSchedule: string | null;
    partitions: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      changelog: string;
      createdAt: string;
      createdBy: string;
      schemaSnapshot: Record<string, any>;
      rowCount: number;
      isActive: boolean;
    }>;
    autoVersion: boolean;
  };

  @Column({
    type: 'simple-enum',
    enum: ['draft', 'active', 'deprecated', 'archived'],
    default: 'draft',
  })
  status: string;

  @Column({ type: 'simple-json', default: '{}', name: 'usage_stats' })
  usageStats: {
    viewCount: number;
    queryCount: number;
    uniqueUsers: number;
    avgQueryTimeMs: number;
    lastQueriedAt: string | null;
    popularFields: Array<{ field: string; count: number }>;
    popularFilters: Array<{ field: string; value: any; count: number }>;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'last_refreshed_at' })
  lastRefreshedAt: Date;

  @Column({ type: Date, nullable: true, name: 'next_refresh_at' })
  nextRefreshAt: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @OneToMany(() => AnalyticsChart, (chart) => chart.dataset)
  charts: AnalyticsChart[];

  @OneToMany(() => AnalyticsDatasetMaterialization, (mat) => mat.dataset)
  materializations: AnalyticsDatasetMaterialization[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
  @Column({ type: 'simple-json', default: '{}', name: 'query_definition' })
  queryDefinition: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}', name: 'metrics_definitions' })
  metricsDefinitions: Array<Record<string, any>>;

  @Column({ type: 'simple-json', default: '{}', name: 'dimensions_definitions' })
  dimensionsDefinitions: Array<Record<string, any>>;

  @Column({ type: 'boolean', name: 'is_materialized', default: false })
  isMaterialized: boolean;

  @Column({ type: 'simple-json', default: '{}', name: 'materialization_config' })
  materializationConfig: Record<string, any>;
}

@Entity('analytics_dataset_materializations')
@Index('IDX_analytics_dataset_mat_dataset', ['datasetId'])
export class AnalyticsDatasetMaterialization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'dataset_id', type: 'uuid' })
  datasetId: string;

  @ManyToOne(() => AnalyticsDataset, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dataset_id' })
  dataset: AnalyticsDataset;

  @Column({ name: 'dashboard_id', type: 'uuid', nullable: true })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ name: 'widget_id', type: 'uuid', nullable: true })
  widgetId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  query: string;

  @Column({ type: 'simple-json', default: '{}' })
  config: {
    storageType: 'table' | 'view' | 'materialized_view' | 'cache_table';
    partitionBy: string[];
    clusterBy: string[];
    indexes: Array<{ fields: string[]; type: string }>;
    compression: string;
    retentionDays: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  schedule: {
    enabled: boolean;
    cron: string | null;
    timezone: string;
    incremental: boolean;
    incrementalField: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  status: {
    state: 'pending' | 'building' | 'ready' | 'stale' | 'error';
    lastBuiltAt: string | null;
    buildDurationMs: number;
    rowCount: number;
    sizeBytes: number;
    error: string | null;
    nextBuildAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('analytics_charts')
@Index('IDX_analytics_charts_org_dataset', ['organizationId', 'datasetId'])
@Index('IDX_analytics_charts_type', ['type'])
export class AnalyticsChart {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'dataset_id', type: 'uuid' })
  datasetId: string;

  @ManyToOne(() => AnalyticsDataset, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dataset_id' })
  dataset: AnalyticsDataset;

  @Column({ name: 'dashboard_id', type: 'uuid', nullable: true })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ name: 'widget_id', type: 'uuid', nullable: true })
  widgetId: string;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  type: string;

  @Column({ type: 'simple-json', default: '{}' })
  config: {
    xAxis: {
      field: string;
      type: 'category' | 'time' | 'value' | 'log';
      title: string;
      format: string;
      sort: 'asc' | 'desc' | 'none';
      limit: number;
      gridLines: boolean;
      axisLine: boolean;
      labels: {
        show: boolean;
        rotate: number;
        format: string;
        fontSize: number;
      };
    };
    yAxis: Array<{
      field: string;
      type: 'value' | 'log' | 'category';
      title: string;
      format: string;
      position: 'left' | 'right';
      min: number | null;
      max: number | null;
      scale: boolean;
      gridLines: boolean;
      axisLine: boolean;
      labels: {
        show: boolean;
        format: string;
        fontSize: number;
      };
    }>;
    series: Array<{
      field: string;
      name: string;
      type: string;
      aggregation: string;
      color: string;
      lineStyle: 'solid' | 'dashed' | 'dotted';
      lineWidth: number;
      showSymbol: boolean;
      symbol: 'circle' | 'rect' | 'triangle' | 'diamond' | 'pin' | 'arrow' | 'none';
      symbolSize: number;
      stack: string | null;
      areaStyle: Record<string, any> | null;
      label: {
        show: boolean;
        position: string;
        format: string;
        fontSize: number;
      };
      emphasis: Record<string, any>;
    }>;
    tooltip: {
      trigger: 'item' | 'axis' | 'none';
      formatter: string | null;
      backgroundColor: string;
      borderColor: string;
      borderWidth: number;
      textStyle: Record<string, any>;
    };
    legend: {
      show: boolean;
      position: 'top' | 'bottom' | 'left' | 'right';
      orient: 'horizontal' | 'vertical';
      selectedMode: boolean | 'single' | 'multiple';
      formatter: string | null;
    };
    grid: {
      top: number | string;
      right: number | string;
      bottom: number | string;
      left: number | string;
      containLabel: boolean;
    };
    zoom: {
      enabled: boolean;
      type: 'slider' | 'inside';
      xAxisIndex: number[];
      yAxisIndex: number[];
    };
    brush: {
      enabled: boolean;
      type: 'rect' | 'polygon';
    };
    dataZoom: Array<{
      type: 'slider' | 'inside';
      xAxisIndex: number[];
      yAxisIndex: number[];
      start: number;
      end: number;
    }>;
    visualMap: Array<{
      type: 'continuous' | 'piecewise';
      dimension: number;
      min: number;
      max: number;
      inRange: Record<string, any>;
      outOfRange: Record<string, any>;
      calculable: boolean;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  query: {
    dimensions: string[];
    measures: Array<{
      field: string;
      aggregation: string;
      alias: string | null;
      format: string | null;
    }>;
    filters: Array<{
      field: string;
      operator: 'equals' | 'not_equals' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'not_in' | 'between' | 'contains' | 'starts_with' | 'ends_with' | 'is_null' | 'is_not_null' | 'regex';
      value: any;
      values: any[];
    }>;
    timeRange: {
      field: string;
      range: 'last_7_days' | 'last_30_days' | 'last_90_days' | 'last_12_months' | 'this_week' | 'this_month' | 'this_quarter' | 'this_year' | 'custom';
      customStart: string | null;
      customEnd: string | null;
      relativeTo: 'now' | 'data_max';
    } | null;
    limit: number;
    offset: number;
    orderBy: Array<{ field: string; direction: 'asc' | 'desc' }>;
    having: Array<{
      field: string;
      aggregation: string;
      operator: string;
      value: any;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  interactions: {
    drillDown: {
      enabled: boolean;
      targetChartId: string | null;
      targetDashboardId: string | null;
      fields: string[];
    };
    crossFilter: {
      enabled: boolean;
      fields: string[];
      charts: string[];
    };
    clickAction: 'filter' | 'drill' | 'url' | 'custom' | 'none';
    clickUrl: string | null;
    customAction: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  styling: {
    theme: 'light' | 'dark' | 'auto' | 'custom';
    backgroundColor: string;
    colorPalette: string[];
    fontFamily: string;
    fontSize: number;
    borderRadius: number;
    shadow: boolean;
    animation: {
      enabled: boolean;
      duration: number;
      easing: string;
    };
    customCSS: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      changelog: string;
      createdAt: string;
      createdBy: string;
      configSnapshot: Record<string, any>;
      isActive: boolean;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @OneToMany(() => AnalyticsDashboardWidget, (widget) => widget.chart)
  dashboardWidgets: AnalyticsDashboardWidget[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}


@Entity('analytics_dashboard_widgets')
@Index('IDX_analytics_dashboard_widgets_dashboard', ['dashboardId'])
@Index('IDX_analytics_dashboard_widgets_chart', ['chartId'])
export class AnalyticsDashboardWidget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'dashboard_id', type: 'uuid' })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ name: 'chart_id', type: 'uuid', nullable: true })
  chartId: string;

  @ManyToOne(() => AnalyticsChart, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'chart_id' })
  chart: AnalyticsChart;

  @Column({ length: 100 })
  type: string;

  @Column({ type: 'simple-json', default: '{}' })
  config: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  position: {
    x: number;
    y: number;
    w: number;
    h: number;
    minW: number;
    minH: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  filters: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  overrides: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  zIndex: number;

  @Column({ type: 'boolean', default: true })
  visible: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('analytics_dashboard_favorites')
@Index('IDX_analytics_dashboard_favs_user', ['userId'])
@Index('IDX_analytics_dashboard_favs_dashboard', ['dashboardId'])
export class AnalyticsDashboardFavorite {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'dashboard_id', type: 'uuid' })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}


@Entity('analytics_report_runs')
@Index('IDX_analytics_report_runs_report', ['reportId'])
@Index('IDX_analytics_report_runs_status', ['status'])
@Index('IDX_analytics_report_runs_created', ['createdAt'])
export class AnalyticsReportRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'report_id', type: 'uuid' })
  reportId: string;

  @ManyToOne(() => AnalyticsReport, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'report_id' })
  report: AnalyticsReport;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-json', default: '{}' })
  parameters: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  filters: Record<string, any>;

  @Column({
    type: 'simple-enum',
    enum: ['pending', 'running', 'completed', 'failed', 'cancelled'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'simple-json', default: '[]' })
  outputs: Array<{
    format: ReportFormat;
    url: string;
    sizeBytes: number;
    checksum: string;
    pageCount: number | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  delivery: Array<{
    recipient: string;
    channel: string;
    status: 'pending' | 'sent' | 'delivered' | 'failed' | 'bounced';
    sentAt: string | null;
    deliveredAt: string | null;
    error: string | null;
    trackingId: string | null;
  }>;

  @Column({ type: 'int', default: 0, name: 'duration_ms' })
  durationMs: number;

  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0, name: 'cost_usd' })
  costUsd: number;

  @Column({ type: 'simple-json', default: '{}', name: 'error_details' })
  errorDetails: {
    message: string | null;
    stack: string | null;
    stage: string | null;
    recoverable: boolean;
  };

  @Column({ type: Date, nullable: true, name: 'started_at' })
  startedAt: Date;

  @Column({ type: Date, nullable: true, name: 'completed_at' })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('analytics_alerts')
@Index('IDX_analytics_alerts_org_status', ['organizationId', 'status'])
@Index('IDX_analytics_alerts_dataset', ['datasetId'])
@Index('IDX_analytics_alerts_chart', ['chartId'])
export class AnalyticsAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ name: 'dataset_id', type: 'uuid', nullable: true })
  datasetId: string;

  @ManyToOne(() => AnalyticsDataset, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dataset_id' })
  dataset: AnalyticsDataset;

  @Column({ name: 'dashboard_id', type: 'uuid', nullable: true })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ name: 'widget_id', type: 'uuid', nullable: true })
  widgetId: string;

  @Column({ name: 'chart_id', type: 'uuid', nullable: true })
  chartId: string;

  @ManyToOne(() => AnalyticsChart, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'chart_id' })
  chart: AnalyticsChart;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  condition: {
    type: AlertCondition | string;
    metric: string;
    field: string | null;
    aggregation: string | null;
    threshold: number;
    secondaryThreshold: number | null;
    comparison: 'gt' | 'lt' | 'eq' | 'neq' | 'between' | 'outside';
    timeWindow: string;
    groupBy: string[];
    filters: Array<{
      field: string;
      operator: string;
      value: any;
    }>;
    customExpression: string | null;
  };

  @Column({
    type: 'simple-enum',
    enum: AlertSeverity,
    default: AlertSeverity.WARNING,
  })
  severity: string;

  @Column({ type: 'simple-json', default: '{}' })
  notification: {
    channels: Array<{
      type: 'email' | 'slack' | 'teams' | 'webhook' | 'pagerduty' | 'opsgenie' | 'sms' | 'push' | 'in_app';
      config: Record<string, any>;
      template: string | null;
      severityFilter: string[];
    }>;
    cooldownMinutes: number;
    deduplicationMinutes: number | null;
    maxNotificationsPerHour: number;
    escalation: {
      enabled: boolean;
      levels: Array<{
        delayMinutes: number;
        channels: string[];
        condition: string | null;
      }>;
    };
    resolution: {
      autoResolve: boolean;
      notifyOnResolution: boolean;
      resolutionCondition: string | null;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  scheduling: {
    enabled: boolean;
    cron: string | null;
    timezone: string;
    businessHoursOnly: boolean;
    businessHours: {
      start: string;
      end: string;
      days: number[];
      timezone: string;
    } | null;
  };

  @Column({
    type: 'simple-enum',
    enum: ['active', 'paused', 'firing', 'resolved', 'disabled'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'simple-json', default: '{}' })
  state: {
    currentValue: number | null;
    previousValue: number | null;
    firingSince: string | null;
    lastFiredAt: string | null;
    lastResolvedAt: string | null;
    fireCount: number;
    resolveCount: number;
    totalDurationMs: number;
    avgDurationMs: number;
  };

  @Column({ type: 'simple-json', default: '[]' })
  history: Array<{
    timestamp: string;
    event: 'fired' | 'resolved' | 'acknowledged' | 'escalated' | 'notification_sent';
    value: number;
    threshold: number;
    message: string;
    notifiedChannels: string[];
    acknowledgedBy: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @OneToMany(() => AnalyticsAlertNotification, (notif) => notif.alert)
  notifications: AnalyticsAlertNotification[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;


  @Column({ type: 'simple-json', default: '{}' })
  threshold: {
    type: string;
    metric: string;
    field: string;
    aggregation: string;
    value: number;
    comparison: 'between' | 'gt' | 'lt' | 'eq' | 'neq' | 'outside';
    secondaryValue: number | null;
    timeWindow: string;
    groupBy: string[];
    filters: Array<Record<string, any>>;
    customExpression: string | null;
    percentage: number | null;
    windowMinutes: number | null;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'notification_config' })
  notificationConfig: {
    channels: string[];
    recipients: string[];
    cooldownMinutes: number;
    deduplicationMinutes: number | null;
    throttle: boolean;
    escalation: Record<string, any> | null;
    template: string | null;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'current_state' })
  currentState: {
    status: string;
    value: number | null;
    currentValue: number | null;
    previousValue: number | null;
    lastEvaluatedAt: Date | null;
    lastTriggeredAt: Date | null;
    lastNotifiedAt: Date | null;
    acknowledgedAt: Date | null;
    acknowledgedBy: string | null;
    triggerCount: number;
    consecutiveBreaches: number;
    resolvedAt: Date | null;
    triggeredAt: string | null;
  };
  @Column({ name: 'last_triggered_at', type: 'timestamptz', nullable: true })
  lastTriggeredAt: Date | null;

  @Column({ name: 'trigger_count', type: 'int', default: 0 })
  triggerCount: number;
}

@Entity('analytics_alert_notifications')
@Index('IDX_analytics_alert_notifs_alert', ['alertId'])
@Index('IDX_analytics_alert_notifs_status', ['status'])
export class AnalyticsAlertNotification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'alert_id', type: 'uuid' })
  alertId: string;

  @ManyToOne(() => AnalyticsAlert, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'alert_id' })
  alert: AnalyticsAlert;

  @Column({ length: 50 })
  channel: string;

  @Column({ length: 255 })
  recipient: string;

  @Column({
    type: 'simple-enum',
    enum: ['pending', 'sent', 'delivered', 'failed', 'bounced'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'text', nullable: true })
  subject: string;

  @Column({ type: 'text', nullable: true })
  body: string;

  @Column({ type: 'simple-json', default: '{}' })
  payload: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  error: string;

  @Column({ type: Date, nullable: true, name: 'sent_at' })
  sentAt: Date;

  @Column({ type: Date, nullable: true, name: 'delivered_at' })
  deliveredAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('analytics_nl_queries')
@Index('IDX_analytics_nl_queries_org_user', ['organizationId', 'userId'])
@Index('IDX_analytics_nl_queries_dataset', ['datasetId'])
export class AnalyticsNLQuery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'dataset_id', type: 'uuid', nullable: true })
  datasetId: string;

  @ManyToOne(() => AnalyticsDataset, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dataset_id' })
  dataset: AnalyticsDataset;

  @Column({ name: 'dashboard_id', type: 'uuid', nullable: true })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ name: 'widget_id', type: 'uuid', nullable: true })
  widgetId: string;

  @Column({ type: 'text' })
  question: string;

  @Column({ type: 'text', nullable: true })
  generatedSQL: string;

  @Column({ type: 'text', nullable: true })
  generatedQuery: string;

  @Column({ type: 'simple-json', default: '{}' })
  result: {
    columns: string[];
    rows: any[][];
    rowCount: number;
    executionTimeMs: number;
    truncated: boolean;
    chartSuggestion: {
      type: string;
      config: Record<string, any>;
    } | null;
    explanation: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  intent: {
    type: 'aggregation' | 'filter' | 'group_by' | 'time_series' | 'comparison' | 'trend' | 'anomaly' | 'forecast' | 'correlation' | 'distribution' | 'top_n' | 'bottom_n' | 'custom';
    entities: Array<{
      type: 'metric' | 'dimension' | 'filter' | 'time_range' | 'limit' | 'order';
      value: string;
      field: string | null;
      confidence: number;
    }>;
    confidence: number;
    ambiguity: string | null;
  };

  @Column({
    type: 'simple-enum',
    enum: ['success', 'partial', 'failed', 'clarification_needed'],
    default: 'success',
  })
  status: string;

  @Column({ type: 'text', nullable: true })
  error: string;

  @Column({ type: 'simple-json', default: '[]' })
  clarifications: Array<{
    question: string;
    options: string[];
    response: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  feedback: {
    helpful: boolean | null;
    rating: number | null;
    comment: string | null;
    corrections: Array<{
      field: string;
      expected: string;
      actual: string;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'executed_at' })
  executedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('analytics_ml_models')
@Index('IDX_analytics_ml_models_org', ['organizationId'])
@Index('IDX_analytics_ml_models_type', ['modelType'])
@Index('IDX_analytics_ml_models_status', ['status'])
export class AnalyticsMLModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ name: 'dataset_id', type: 'uuid', nullable: true })
  datasetId: string;

  @ManyToOne(() => AnalyticsDataset, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dataset_id' })
  dataset: AnalyticsDataset;

  @Column({ name: 'dashboard_id', type: 'uuid', nullable: true })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ name: 'widget_id', type: 'uuid', nullable: true })
  widgetId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  modelType: string;

  @Column({ length: 100 })
  algorithm: string;

  @Column({ type: 'simple-json', default: '{}' })
  config: {
    targetField: string;
    featureFields: string[];
    timeField: string | null;
    forecastHorizon: number | null;
    frequency: string | null;
    hyperparameters: Record<string, any>;
    preprocessing: Array<{
      step: string;
      config: Record<string, any>;
    }>;
    validation: {
      method: 'holdout' | 'kfold' | 'timeseries_split' | 'walk_forward';
      testSize: number;
      cvFolds: number;
      stride: number | null;
      gap: number | null;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  training: {
    status: 'pending' | 'running' | 'completed' | 'failed';
    startedAt: string | null;
    completedAt: string | null;
    durationMs: number;
    progress: number;
    logs: Array<{
      timestamp: string;
      level: string;
      message: string;
      metrics: Record<string, number> | null;
    }>;
    resources: {
      cpuHours: number;
      gpuHours: number;
      memoryGB: number;
      storageGB: number;
    };
    error: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metrics: {
    training: Record<string, number>;
    validation: Record<string, number>;
    test: Record<string, number> | null;
    crossValidation: Array<Record<string, number>> | null;
    featureImportance: Array<{ feature: string; importance: number }> | null;
    confusionMatrix: number[][] | null;
    rocCurve: Array<{ fpr: number; tpr: number }> | null;
    precisionRecallCurve: Array<{ precision: number; recall: number }> | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  deployment: {
    status: 'not_deployed' | 'deploying' | 'deployed' | 'failed' | 'stopped';
    endpoint: string | null;
    version: string | null;
    replicas: number;
    autoscaling: {
      enabled: boolean;
      minReplicas: number;
      maxReplicas: number;
      targetCPUUtilization: number;
    };
    deployedAt: string | null;
    lastPredictionAt: string | null;
    predictionCount: number;
    avgLatencyMs: number;
    errorRate: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: {
    driftDetection: {
      enabled: boolean;
      method: 'ks_test' | 'psi' | 'wasserstein' | 'custom';
      threshold: number;
      checkIntervalHours: number;
      lastCheckAt: string | null;
      driftDetected: boolean;
      driftDetails: Record<string, any> | null;
    };
    performanceMonitoring: {
      enabled: boolean;
      metrics: string[];
      alertThresholds: Record<string, number>;
      lastEvaluationAt: string | null;
    };
    dataQuality: {
      enabled: boolean;
      checks: string[];
      lastCheckAt: string | null;
    };
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('analytics_semantic_layer')
@Index('IDX_analytics_semantic_layer_org', ['organizationId'])
export class AnalyticsSemanticLayer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  entities: Array<{
    name: string;
    label: string;
    description: string;
    type: 'dimension' | 'measure' | 'entity' | 'relationship';
    datasetId: string;
    fields: Array<{
      name: string;
      label: string;
      description: string;
      type: 'string' | 'number' | 'boolean' | 'date' | 'datetime';
      semanticType: string;
      aggregation: string | null;
      format: string | null;
      visible: boolean;
      synonyms: string[];
      examples: string[];
    }>;
    primaryKey: string[];
    relationships: Array<{
      name: string;
      targetEntity: string;
      type: 'one_to_one' | 'one_to_many' | 'many_to_one' | 'many_to_many';
      sourceFields: string[];
      targetFields: string[];
    }>;
    calculations: Array<{
      name: string;
      label: string;
      expression: string;
      returnType: string;
      description: string;
      tags: string[];
    }>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  metrics: Array<{
    name: string;
    label: string;
    description: string;
    type: 'simple' | 'ratio' | 'derived' | 'composite' | 'window' | 'custom';
    formula: string;
    numerator: string | null;
    denominator: string | null;
    dimensions: string[];
    filters: Array<{
      field: string;
      operator: string;
      value: any;
    }>;
    timeGrain: 'day' | 'week' | 'month' | 'quarter' | 'year' | 'auto';
    format: string;
    owner: string | null;
    tags: string[];
    certified: boolean;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  dimensions: Array<{
    name: string;
    label: string;
    description: string;
    type: 'categorical' | 'temporal' | 'geographic' | 'hierarchical' | 'custom';
    hierarchy: Array<{
      level: number;
      field: string;
      label: string;
    }> | null;
    values: Array<{ value: any; label: string }> | null;
    tags: string[];
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  businessViews: Array<{
    name: string;
    label: string;
    description: string;
    entities: string[];
    metrics: string[];
    dimensions: string[];
    defaultFilters: Record<string, any>;
    audience: string[];
    certified: boolean;
    owner: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  governance: {
    owners: Array<{
      userId: string;
      role: 'owner' | 'steward' | 'consumer';
    }>;
    sensitivity: 'public' | 'internal' | 'confidential' | 'restricted';
    complianceTags: string[];
    dataLineage: boolean;
    auditLog: boolean;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 1, name: 'version' })
  version: number;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
