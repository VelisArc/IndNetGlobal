import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DashboardLayoutType {
  GRID = 'grid',
  FLEX = 'flex',
  MASONRY = 'masonry',
}

export enum WidgetType {
  KPI_CARD = 'kpi_card',
  LINE_CHART = 'line_chart',
  BAR_CHART = 'bar_chart',
  PIE_CHART = 'pie_chart',
  AREA_CHART = 'area_chart',
  SCATTER_PLOT = 'scatter_plot',
  HEATMAP = 'heatmap',
  TABLE = 'table',
  PIVOT_TABLE = 'pivot_table',
  GAUGE = 'gauge',
  FUNNEL = 'funnel',
  TREEMAP = 'treemap',
  SANKEY = 'sankey',
  GEO_MAP = 'geo_map',
  TEXT = 'text',
  IMAGE = 'image',
  IFRAME = 'iframe',
  CUSTOM = 'custom',
}

export enum DataSourceType {
  SQL_QUERY = 'sql_query',
  REST_API = 'rest_api',
  GRAPHQL = 'graphql',
  ELASTICSEARCH = 'elasticsearch',
  REDIS = 'redis',
  CUSTOM_FUNCTION = 'custom_function',
}

@Entity('bi_dashboards')
@Index(['organization_id', 'is_active'])
@Index(['organization_id', 'created_by'])
export class BiDashboard {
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

  @Column({ type: 'simple-json', default: '{}' })
  layout: {
    type: DashboardLayoutType;
    columns: number;
    rowHeight: number;
    gap: number;
    breakpoints: Record<string, number>;
  };

  @Column({ type: 'simple-json', default: '[]' })
  widgets: BiWidget[];

  @Column({ type: 'simple-json', nullable: true })
  globalFilters: BiGlobalFilter[];

  @Column({ type: 'simple-json', default: '{}' })
  theme: {
    mode: 'light' | 'dark' | 'auto';
    primaryColor: string;
    backgroundColor: string;
    fontFamily: string;
    borderRadius: number;
  };

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: false })
  is_public: boolean;

  @Column({ default: false })
  is_system: boolean;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'simple-json', default: '{}' })
  permissions: {
    view: string[];
    edit: string[];
    admin: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  settings: {
    autoRefresh: number;
    timezone: string;
    dateFormat: string;
    numberFormat: string;
    cacheTTL: number;
  };

  @Column({ type: 'int', default: 0 })
  view_count: number;

  @Column({ type: Date, nullable: true })
  last_viewed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface BiWidget {
  id: string;
  type: WidgetType;
  title: string;
  description?: string;
  position: {
    x: number;
    y: number;
    w: number;
    h: number;
    minW?: number;
    minH?: number;
    maxW?: number;
    maxH?: number;
  };
  dataSource: BiDataSource;
  visualization: BiVisualizationConfig;
  filters: BiWidgetFilter[];
  interactions: BiInteraction[];
  conditionalFormatting?: BiConditionalFormat[];
  drillDown?: BiDrillDown;
  refreshInterval?: number;
  cacheTTL?: number;
  isVisible: boolean;
  error?: string;
  lastUpdated?: Date;
}

export interface BiDataSource {
  id: string;
  type: DataSourceType;
  name: string;
  config: {
    query?: string;
    parameters?: Record<string, any>;
    endpoint?: string;
    method?: string;
    headers?: Record<string, string>;
    body?: any;
    variables?: Record<string, any>;
    functionName?: string;
    functionParams?: Record<string, any>;
  };
  transformations?: BiTransformation[];
  previewData?: any[];
  schema?: BiFieldSchema[];
}

export interface BiTransformation {
  id: string;
  type: 'filter' | 'group' | 'aggregate' | 'calculate' | 'pivot' | 'join' | 'union' | 'sort' | 'limit' | 'custom';
  config: Record<string, any>;
  order: number;
}

export interface BiFieldSchema {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'date' | 'datetime' | 'json';
  label?: string;
  format?: string;
  isDimension: boolean;
  isMeasure: boolean;
  aggregation?: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'count_distinct' | 'median' | 'percentile';
}

export interface BiVisualizationConfig {
  xAxis?: BiAxisConfig;
  yAxis?: BiAxisConfig;
  series: BiSeriesConfig[];
  colors?: string[];
  legend?: BiLegendConfig;
  tooltip?: BiTooltipConfig;
  grid?: BiGridConfig;
  annotations?: BiAnnotation[];
  zoom?: BiZoomConfig;
  brush?: BiBrushConfig;
}

export interface BiAxisConfig {
  field: string;
  label?: string;
  type?: 'category' | 'value' | 'time' | 'log';
  min?: number;
  max?: number;
  interval?: number;
  formatter?: string;
  rotate?: number;
}

export interface BiSeriesConfig {
  field: string;
  name?: string;
  type?: 'line' | 'bar' | 'area' | 'scatter' | 'pie';
  stack?: string;
  yAxisIndex?: number;
  itemStyle?: Record<string, any>;
  label?: BiLabelConfig;
  emphasis?: Record<string, any>;
}

export interface BiLabelConfig {
  show: boolean;
  position?: string;
  formatter?: string;
  color?: string;
  fontSize?: number;
}

export interface BiLegendConfig {
  show: boolean;
  position?: 'top' | 'bottom' | 'left' | 'right';
  orient?: 'horizontal' | 'vertical';
}

export interface BiTooltipConfig {
  show: boolean;
  trigger?: 'item' | 'axis' | 'nothing';
  formatter?: string;
}

export interface BiGridConfig {
  show: boolean;
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
}

export interface BiAnnotation {
  type: 'line' | 'area' | 'point' | 'text';
  value: any;
  label?: string;
  style?: Record<string, any>;
}

export interface BiZoomConfig {
  enabled: boolean;
  type?: 'slider' | 'inside';
  start?: number;
  end?: number;
}

export interface BiBrushConfig {
  enabled: boolean;
  type?: 'rect' | 'polygon';
}

export interface BiWidgetFilter {
  id: string;
  field: string;
  operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'like' | 'ilike' | 'between' | 'is_null' | 'is_not_null';
  value: any;
  label?: string;
  isGlobal: boolean;
  isRequired: boolean;
  defaultValue?: any;
}

export interface BiGlobalFilter {
  id: string;
  field: string;
  label: string;
  type: 'select' | 'multiselect' | 'date' | 'daterange' | 'number' | 'text' | 'boolean';
  defaultValue?: any;
  options?: { value: any; label: string }[];
  dataSource?: BiDataSource;
  affects: string[];
}

export interface BiInteraction {
  type: 'filter' | 'drill_down' | 'drill_through' | 'url' | 'custom_action';
  trigger: 'click' | 'double_click' | 'hover' | 'context_menu';
  config: Record<string, any>;
}

export interface BiConditionalFormat {
  id: string;
  field: string;
  condition: {
    operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'ne' | 'between' | 'contains' | 'starts_with' | 'ends_with';
    value: any;
    value2?: any;
  };
  format: {
    backgroundColor?: string;
    color?: string;
    fontWeight?: string;
    fontStyle?: string;
    icon?: string;
  };
}

export interface BiDrillDown {
  enabled: boolean;
  levels: BiDrillDownLevel[];
  currentLevel: number;
}

export interface BiDrillDownLevel {
  id: string;
  name: string;
  dataSource: BiDataSource;
  groupBy: string[];
  parentField: string;
  childField: string;
}