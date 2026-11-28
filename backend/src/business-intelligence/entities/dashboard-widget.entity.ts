import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Dashboard } from './dashboard.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { Report } from './report.entity';

export enum WidgetType {
  KPI = 'kpi',
  CHART = 'chart',
  TABLE = 'table',
  PIVOT_TABLE = 'pivot_table',
  GAUGE = 'gauge',
  PROGRESS = 'progress',
  MAP = 'map',
  HEATMAP = 'heatmap',
  FUNNEL = 'funnel',
  SANKEY = 'sankey',
  TREEMAP = 'treemap',
  WORD_CLOUD = 'word_cloud',
  TEXT = 'text',
  IMAGE = 'image',
  IFRAME = 'iframe',
  CUSTOM = 'custom',
}

export enum ChartType {
  BAR = 'bar',
  LINE = 'line',
  AREA = 'area',
  PIE = 'pie',
  DONUT = 'donut',
  SCATTER = 'scatter',
  BUBBLE = 'bubble',
  RADAR = 'radar',
  POLAR = 'polar',
  WATERFALL = 'waterfall',
  CANDLESTICK = 'candlestick',
  BOX_PLOT = 'box_plot',
  VIOLIN = 'violin',
  SUNBURST = 'sunburst',
}

@Entity('bi_dashboard_widgets')
@Index(['dashboardId', 'order'])
@Index(['widgetType'])
export class DashboardWidget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: WidgetType })
  widgetType: WidgetType;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  subtitle: string;

  @Column({ type: 'jsonb', nullable: true })
  config: {
    // Chart config
    chartType?: ChartType;
    xAxis?: string;
    yAxis?: string | string[];
    groupBy?: string;
    colors?: string[];
    showLegend?: boolean;
    showTooltip?: boolean;
    showGrid?: boolean;
    animations?: boolean;
    stacking?: 'normal' | 'percent' | 'none';

    // KPI config
    valueColumn?: string;
    comparisonColumn?: string;
    format?: 'number' | 'currency' | 'percentage' | 'duration' | 'bytes' | 'custom';
    decimals?: number;
    prefix?: string;
    suffix?: string;
    trendDirection?: 'up' | 'down' | 'neutral';
    targetValue?: number;
    thresholds?: Array<{ value: number; color: string; label: string }>;

    // Table config
    columns?: Array<{
      field: string;
      header: string;
      type: 'text' | 'number' | 'date' | 'boolean' | 'currency' | 'percentage' | 'progress' | 'badge' | 'action';
      width?: number;
      sortable?: boolean;
      filterable?: boolean;
      formatter?: string;
      alignment?: 'left' | 'center' | 'right';
    }>;
    pagination?: { enabled: boolean; pageSize: number };
    sorting?: { field: string; direction: 'asc' | 'desc' };
    rowActions?: Array<{ label: string; action: string; icon?: string; condition?: string }>;

    // Map config
    mapType?: 'choropleth' | 'bubble' | 'heatmap' | 'cluster';
    geoJsonUrl?: string;
    locationField?: string;
    valueField?: string;
    colorScale?: string[];

    // Text/Image/Iframe config
    content?: string;
    imageUrl?: string;
    iframeUrl?: string;
    markdown?: boolean;

    // Common
    refreshInterval?: number;
    drillDown?: { enabled: boolean; targetDashboardId?: string; targetReportId?: string; params?: Record<string, any> };
    clickAction?: { type: 'filter' | 'drillDown' | 'url' | 'custom'; config: Record<string, any> };
  };

  @Column({ type: 'jsonb', nullable: true })
  dataConfig: {
    sourceType: 'report' | 'query' | 'api' | 'static';
    reportId?: string;
    query?: string;
    apiEndpoint?: string;
    staticData?: any[];
    transformations?: Array<{
      type: 'filter' | 'aggregate' | 'pivot' | 'calculate' | 'format' | 'sort' | 'limit';
      config: Record<string, any>;
    }>;
    cacheTtl?: number;
  };

  @Column({ type: 'int', default: 0 })
  order: number;

  @Column({ type: 'jsonb', nullable: true })
  style: {
    backgroundColor?: string;
    borderColor?: string;
    borderRadius?: number;
    boxShadow?: string;
    padding?: string;
    titleStyle?: Record<string, any>;
    subtitleStyle?: Record<string, any>;
  };

  @Column({ type: 'boolean', default: true })
  visible: boolean;

  @Column({ type: 'boolean', default: false })
  loading: boolean;

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @Column({ type: 'timestamp', nullable: true })
  lastRefreshedAt: Date;

  @ManyToOne(() => Dashboard, (dashboard) => dashboard.widgets, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: Dashboard;

  @Column({ type: 'uuid' })
  dashboardId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Report, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'report_id' })
  report: Report;

  @Column({ type: 'uuid', nullable: true })
  reportId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}