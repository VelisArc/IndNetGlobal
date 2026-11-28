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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum WidgetType {
  CHART_LINE = 'chart_line',
  CHART_BAR = 'chart_bar',
  CHART_PIE = 'chart_pie',
  CHART_DONUT = 'chart_donut',
  CHART_AREA = 'chart_area',
  CHART_SCATTER = 'chart_scatter',
  CHART_HEATMAP = 'chart_heatmap',
  CHART_GAUGE = 'chart_gauge',
  CHART_KPI = 'chart_kpi',
  TABLE = 'table',
  PIVOT_TABLE = 'pivot_table',
  METRIC_CARD = 'metric_card',
  PROGRESS_BAR = 'progress_bar',
  FUNNEL = 'funnel',
  TREEMAP = 'treemap',
  SUNBURST = 'sunburst',
  SANKEY = 'sankey',
  MAP = 'map',
  TEXT = 'text',
  IMAGE = 'image',
  IFRAME = 'iframe',
  CUSTOM = 'custom',
}

export enum WidgetDataSource {
  SQL = 'sql',
  API = 'api',
  CUBE = 'cube',
  DATASET = 'dataset',
  MANUAL = 'manual',
  REALTIME = 'realtime',
}

@Entity('bi_widgets')
@Index(['organizationId', 'type'])
@Index(['organizationId', 'dataSource'])
@Index(['organizationId', 'isTemplate'])
export class Widget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    name: 'data_source',
    type: 'enum',
    enum: WidgetType,
  })
  type: WidgetType;

  @Column({
    type: 'enum',
    enum: WidgetDataSource,
    default: WidgetDataSource.SQL,
  })
  dataSource: WidgetDataSource;

  @Column({ type: 'text', nullable: true })
  query: string;

  @Column({ name: 'api_config', type: 'jsonb', nullable: true })
  apiConfig: {
    url: string;
    method: string;
    headers: Record<string, string>;
    params: Record<string, any>;
    authentication?: { type: string; credentials: Record<string, string> };
  };

  @Column({ name: 'dataset_id', type: 'uuid', nullable: true })
  datasetId: string;

  @Column({ name: 'visualization_config', type: 'jsonb', nullable: true })
  visualizationConfig: Record<string, any>;

  @Column({ name: 'drill_down_config', type: 'jsonb', nullable: true })
  drillDownConfig: {
    enabled: boolean;
    targetWidgetId?: string;
    targetDashboardId?: string;
    parameters: Record<string, string>;
    filters?: Record<string, any>;
  };

  @Column({ name: 'alert_config', type: 'jsonb', nullable: true })
  alertConfig: {
    enabled: boolean;
    conditions: Array<{
      metric: string;
      operator: 'gt' | 'lt' | 'eq' | 'gte' | 'lte' | 'neq';
      threshold: number;
      severity: 'info' | 'warning' | 'critical';
    }>;
    notifications: Array<{ type: 'email' | 'webhook' | 'in_app' | 'slack' | 'teams'; config: Record<string, any>; template?: string }>;
  };

  @Column({ name: 'cache_ttl_seconds', type: 'int', default: 300 })
  cacheTtlSeconds: number;

  @Column({ name: 'is_template', type: 'boolean', default: false })
  isTemplate: boolean;

  @Column({ name: 'template_parameters', type: 'jsonb', nullable: true })
  templateParameters: Array<{
    name: string;
    type: string;
    required: boolean;
    default?: any;
    description: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'organization_id', type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
