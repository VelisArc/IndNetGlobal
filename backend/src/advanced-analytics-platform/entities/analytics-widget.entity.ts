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
import { AnalyticsDashboard } from './analytics-dashboard.entity';
import { AnalyticsPlatform } from './analytics-platform.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum WidgetType {
  CHART_LINE = 'chart_line',
  CHART_BAR = 'chart_bar',
  CHART_AREA = 'chart_area',
  CHART_PIE = 'chart_pie',
  CHART_DONUT = 'chart_donut',
  CHART_SCATTER = 'chart_scatter',
  CHART_BUBBLE = 'chart_bubble',
  CHART_HEATMAP = 'chart_heatmap',
  CHART_TREEMAP = 'chart_treemap',
  CHART_FUNNEL = 'chart_funnel',
  CHART_GANTT = 'chart_gantt',
  CHART_WATERFALL = 'chart_waterfall',
  CHART_BULLET = 'chart_bullet',
  CHART_RADAR = 'chart_radar',
  CHART_POLAR = 'chart_polar',
  TABLE = 'table',
  PIVOT_TABLE = 'pivot_table',
  KPI = 'kpi',
  GAUGE = 'gauge',
  SCORECARD = 'scorecard',
  MAP = 'map',
  GEO_CHART = 'geo_chart',
  SANKEY = 'sankey',
  SUNBURST = 'sunburst',
  TEXT = 'text',
  MARKDOWN = 'markdown',
  IMAGE = 'image',
  IFRAME = 'iframe',
  CUSTOM = 'custom',
}

export enum WidgetStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
}

@Entity('analytics_widgets')
@Index(['dashboardId', 'status'])
@Index(['platformId', 'type'])
export class AnalyticsWidget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, (d) => d.widgets, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ type: 'uuid' })
  platformId: string;

  @ManyToOne(() => AnalyticsPlatform, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'platform_id' })
  platform: AnalyticsPlatform;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: WidgetType,
    default: WidgetType.CHART_LINE,
  })
  type: WidgetType;

  @Column({
    type: 'simple-enum',
    enum: WidgetStatus,
    default: WidgetStatus.ACTIVE,
  })
  status: WidgetStatus;

  @Column({ type: 'simple-json', default: '{}' })
  data: {
    query: {
      type: 'sql' | 'nosql' | 'api' | 'function' | 'dataset';
      source: string;
      statement: string;
      parameters: Record<string, unknown>;
      transformations: Array<{
        type: 'filter' | 'aggregate' | 'pivot' | 'join' | 'union' | 'calculate' | 'format';
        config: Record<string, unknown>;
      }>;
      cache: { enabled: boolean; ttlSeconds: number; key: string };
    };
    result: {
      columns: Array<{ name: string; type: string; format?: string }>;
      rows: unknown[][];
      metadata: { rowCount: number; columnCount: number; executionTimeMs: number; cached: boolean };
    };
    sampleData: unknown[][];
  };

  @Column({ type: 'simple-json', default: '{}' })
  visualization: {
    library: 'recharts' | 'chart.js' | 'd3' | 'echarts' | 'highcharts' | 'plotly' | 'custom';
    config: Record<string, unknown>;
    theme: Record<string, unknown>;
    animations: boolean;
    responsive: boolean;
    accessibility: { enabled: boolean; description: string; keyboardNavigation: boolean };
  };

  @Column({ type: 'simple-json', default: '{}' })
  interactions: {
    drillDown: { enabled: boolean; targetDashboardId: string | null; parameters: Record<string, unknown> };
    drillThrough: { enabled: boolean; url: string | null; parameters: Record<string, unknown> };
    filtering: { enabled: boolean; crossFilter: boolean; filterTypes: string[] };
    sorting: { enabled: boolean; defaultSort: { column: string; direction: 'asc' | 'desc' } | null };
    pagination: { enabled: boolean; pageSize: number };
    selection: { enabled: boolean; mode: 'single' | 'multiple'; persist: boolean };
    export: { enabled: boolean; formats: string[] };
    tooltip: { enabled: boolean; format: string | null; followCursor: boolean };
  };

  @Column({ type: 'simple-json', default: '{}' })
  alerts: {
    enabled: boolean;
    rules: Array<{
      id: string;
      name: string;
      condition: string;
      threshold: number;
      operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'between' | 'outside';
      severity: 'info' | 'warning' | 'critical';
      notificationChannels: string[];
      cooldownMinutes: number;
    }>;
    evaluationIntervalMinutes: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    lastRenderTimeMs: number;
    lastDataFetchTimeMs: number;
    renderCount: number;
    errorCount: number;
    lastError: string | null;
    lastErrorAt: string | null;
    averageRenderTimeMs: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}