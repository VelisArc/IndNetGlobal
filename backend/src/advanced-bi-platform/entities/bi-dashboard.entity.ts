import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type BIWidgetType = 'chart' | 'table' | 'metric' | 'map' | 'gauge' | 'heatmap' | 'sankey' | 'funnel';

export type BIChartType =
  | 'bar'
  | 'line'
  | 'area'
  | 'pie'
  | 'donut'
  | 'scatter'
  | 'bubble'
  | 'heatmap'
  | 'candlestick'
  | 'gauge'
  | 'funnel'
  | 'sankey';

export type BIDashboardStatus = 'draft' | 'published' | 'archived';
export type BIWidgetStatus = 'active' | 'inactive' | 'error';

@Entity('bi_dashboards')
@Index('IDX_bi_dashboard_org', ['organization_id'])
@Index('IDX_bi_dashboard_owner', ['owner_id'])
@Index('IDX_bi_dashboard_status', ['status'])
@Index('IDX_bi_dashboard_created', ['created_at'])
export class BIDashboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string | null;

  @Column({ length: 36 })
  owner_id: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: BIDashboardStatus;

  @Column({ type: 'simple-json', default: '{}' })
  layout: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  filters: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  theme: Record<string, any>;

  @Column({ type: 'simple-array', default: '' })
  tags: string[];

  @Column({ default: false })
  is_public: boolean;

  @Column({ default: false })
  is_favorite: boolean;

  @Column({ default: 0 })
  view_count: number;

  @Column({ nullable: true })
  last_viewed_at: Date | null;

  @Column({ length: 200, nullable: true })
  refresh_interval: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('bi_widgets')
@Index('IDX_bi_widget_dashboard', ['dashboard_id'])
@Index('IDX_bi_widget_type', ['widget_type'])
@Index('IDX_bi_widget_status', ['status'])
export class BIWidget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  dashboard_id: string;

  @ManyToOne(() => BIDashboard, (dashboard) => dashboard.id, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  dashboard: BIDashboard;

  @Column({ length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 30 })
  widget_type: BIWidgetType;

  @Column({ type: 'varchar', length: 30 })
  chart_type: BIChartType;

  @Column({ type: 'simple-json', default: '{}' })
  config: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  data_source: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  position: Record<string, any>;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: BIWidgetStatus;

  @Column({ type: 'int', default: 0 })
  order_index: number;

  @Column({ nullable: true })
  last_error: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('bi_data_sources')
@Index('IDX_bi_datasource_org', ['organization_id'])
@Index('IDX_bi_datasource_type', ['type'])
export class BIDataSource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column('text')
  description: string;

  @Column({ type: 'varchar', length: 50 })
  type: 'database' | 'api' | 'file' | 'stream' | 'warehouse';

  @Column({ type: 'simple-json', default: '{}' })
  connection_config: Record<string, any>;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: 'active' | 'inactive' | 'error' | 'syncing';

  @Column({ nullable: true })
  last_synced_at: Date | null;

  @Column({ nullable: true })
  sync_error: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('bi_reports')
@Index('IDX_bi_report_org', ['organization_id'])
@Index('IDX_bi_report_owner', ['owner_id'])
@Index('IDX_bi_report_schedule', ['schedule'])
export class BIReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string | null;

  @Column({ length: 36 })
  owner_id: string;

  @Column({ length: 36, nullable: true })
  dashboard_id: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  query_config: Record<string, any>;

  @Column({ length: 20 })
  schedule: string | null;

  @Column({ type: 'simple-array', default: '' })
  recipients: string[];

  @Column({ default: true })
  is_enabled: boolean;

  @Column({ nullable: true })
  last_run_at: Date | null;

  @Column({ nullable: true })
  last_run_status: 'success' | 'failed' | null;

  @Column({ nullable: true })
  last_run_error: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('bi_alerts')
@Index('IDX_bi_alert_org', ['organization_id'])
@Index('IDX_bi_alert_status', ['status'])
@Index('IDX_bi_alert_dashboard', ['dashboard_id'])
export class BIAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string | null;

  @Column({ length: 36 })
  dashboard_id: string;

  @Column({ length: 36, nullable: true })
  widget_id: string | null;

  @Column('text')
  condition: string;

  @Column({ type: 'simple-json', default: '{}' })
  notification_config: Record<string, any>;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: 'active' | 'inactive' | 'triggered' | 'resolved';

  @Column({ default: 0 })
  trigger_count: number;

  @Column({ nullable: true })
  last_triggered_at: Date | null;

  @Column({ nullable: true })
  last_trigger_value: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}