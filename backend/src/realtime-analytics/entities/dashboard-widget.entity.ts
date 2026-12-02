import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export enum WidgetType {
  LINE_CHART = 'line_chart',
  BAR_CHART = 'bar_chart',
  AREA_CHART = 'area_chart',
  PIE_CHART = 'pie_chart',
  DONUT_CHART = 'donut_chart',
  GAUGE = 'gauge',
  SINGLE_STAT = 'single_stat',
  TABLE = 'table',
  HEATMAP = 'heatmap',
  SCATTER_PLOT = 'scatter_plot',
  HISTOGRAM = 'histogram',
  TIME_SERIES = 'time_series',
  MAP = 'map',
  TEXT = 'text',
  MARKDOWN = 'markdown',
  CUSTOM = 'custom',
}

export enum WidgetStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
}

export enum RefreshInterval {
  REALTIME = 'realtime',
  SECONDS_5 = '5s',
  SECONDS_10 = '10s',
  SECONDS_30 = '30s',
  MINUTE_1 = '1m',
  MINUTE_5 = '5m',
  MINUTE_15 = '15m',
  HOUR_1 = '1h',
  MANUAL = 'manual',
}

@Entity('dashboard_widgets')
@Index(['organizationId', 'dashboardId'])
@Index(['organizationId', 'widgetType'])
@Index(['organizationId', 'status'])
export class DashboardWidget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'uuid', nullable: true })
  dashboardId: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 30 })
  widgetType: WidgetType;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: WidgetStatus;

  @Column({ type: 'simple-json', nullable: true })
  query: WidgetQuery;

  @Column({ type: 'simple-json', nullable: true })
  visualization: WidgetVisualization;

  @Column({ type: 'simple-json', nullable: true })
  layout: WidgetLayout;

  @Column({ type: 'varchar', length: 20, default: '1m' })
  refreshInterval: RefreshInterval;

  @Column({ type: 'simple-json', nullable: true })
  dataSource: DataSourceConfig;

  @Column({ type: 'simple-json', nullable: true })
  transformations: DataTransformation[];

  @Column({ type: 'simple-json', nullable: true })
  thresholds: WidgetThreshold[];

  @Column({ type: 'simple-json', nullable: true })
  annotations: WidgetAnnotation[];

  @Column({ type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;
}

export interface WidgetQuery {
  type: 'sql' | 'promql' | 'influxql' | 'elasticsearch' | 'mongodb' | 'custom';
  query: string;
  parameters?: Record<string, any>;
  timeRange?: TimeRange;
  limit?: number;
}

export interface TimeRange {
  type: 'relative' | 'absolute';
  value?: string;
  start?: Date;
  end?: Date;
}

export interface WidgetVisualization {
  xAxis?: AxisConfig;
  yAxis?: AxisConfig[];
  series?: SeriesConfig[];
  colors?: string[];
  legend?: LegendConfig;
  tooltip?: TooltipConfig;
  zoom?: ZoomConfig;
  brush?: BrushConfig;
}

export interface AxisConfig {
  field: string;
  label?: string;
  type: 'linear' | 'log' | 'time' | 'category' | 'value';
  min?: number;
  max?: number;
  tickFormat?: string;
  gridLines?: boolean;
}

export interface SeriesConfig {
  field: string;
  name?: string;
  type: 'line' | 'bar' | 'area' | 'scatter' | 'pie' | 'gauge';
  color?: string;
  yAxisIndex?: number;
  stack?: string;
  smooth?: boolean;
  showSymbol?: boolean;
}

export interface LegendConfig {
  show: boolean;
  position: 'top' | 'bottom' | 'left' | 'right' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  orient: 'horizontal' | 'vertical';
}

export interface TooltipConfig {
  show: boolean;
  trigger: 'item' | 'axis' | 'none';
  formatter?: string;
  backgroundColor?: string;
  borderColor?: string;
}

export interface ZoomConfig {
  enabled: boolean;
  mode: 'x' | 'y' | 'xy';
  throttle?: number;
}

export interface BrushConfig {
  enabled: boolean;
  mode: 'x' | 'y' | 'xy';
}

export interface WidgetLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  minWidth?: number;
  minHeight?: number;
  maxWidth?: number;
  maxHeight?: number;
  static?: boolean;
}

export interface DataSourceConfig {
  type: 'stream' | 'database' | 'api' | 'cache' | 'static';
  streamId?: string;
  connectionId?: string;
  endpoint?: string;
  cacheTtlMs?: number;
}

export interface DataTransformation {
  type: 'filter' | 'map' | 'reduce' | 'groupBy' | 'sort' | 'limit' | 'pivot' | 'unpivot' | 'calculate' | 'format' | 'custom';
  config: Record<string, any>;
  order: number;
}

export interface WidgetThreshold {
  field: string;
  condition: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'between' | 'outside';
  value: number | [number, number];
  color: string;
  label?: string;
}

export interface WidgetAnnotation {
  type: 'mark_line' | 'mark_area' | 'mark_point' | 'text';
  value?: number | [number, number];
  xAxis?: string | Date;
  yAxis?: string | number;
  label?: string;
  color?: string;
  lineStyle?: Record<string, any>;
}