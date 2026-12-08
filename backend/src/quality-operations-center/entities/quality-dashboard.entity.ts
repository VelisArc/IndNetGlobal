import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DASHBOARD_LAYOUTS = ['grid', 'timeline', 'kanban', 'matrix', 'carousel'] as const;
export const WIDGET_TYPES = [
  'kpis',
  'charts',
  'table',
  'alerts',
  'timeline',
  'progress',
  'map',
  'gauge',
  'status',
  'metrics',
] as const;

export type DashboardLayout = (typeof DASHBOARD_LAYOUTS)[number];
export type WidgetType = (typeof WIDGET_TYPES)[number];

@Index('IDX_qod_dashboards_org', ['organization_id'])
@Entity('quality_dashboards')
export class QualityDashboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 50, default: 'grid' })
  layout: DashboardLayout;

  @Column({ default: true })
  is_public: boolean;

  @Column({ length: 50, default: 'owner' })
  sharing_level: 'owner' | 'team' | 'organization' | 'public';

  @Column({ default: false })
  is_starred: boolean;

  @Column({ default: false })
  is_favorite: boolean;

  @Column({ type: 'int', default: 0 })
  view_count: number;

  @Column({ type: 'simple-json', default: '[]' })
  filters: unknown[];

  @Column({ nullable: true })
  description: string | null;

  @Column({ type: 'simple-json', nullable: true })
  layout_config: {
    grid_size?: number;
    widget_count?: number;
    responsive_breakpoints?: Record<string, number>;
  } | null;

  @OneToMany(() => DashboardWidget, (widget) => widget.dashboard)
  widgets: DashboardWidget[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Index('IDX_qod_widgets_dashboard', ['dashboard_id'])
@Entity('quality_dashboard_widgets')
export class DashboardWidget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => QualityDashboard, (dashboard) => dashboard.widgets, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: QualityDashboard;

  @Column('uuid')
  dashboard_id: string;

  @Column({ length: 50 })
  type: WidgetType;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'int' })
  position_x: number;

  @Column({ type: 'int' })
  position_y: number;

  @Column({ type: 'int', default: 4 })
  width: number;

  @Column({ type: 'int', default: 4 })
  height: number;

  @Column({ type: 'simple-json', nullable: true })
  data_source: {
    metric_type?: string;
    metric_name?: string;
    time_range?: string;
    filters?: Record<string, any>;
    group_by?: string[];
    aggregation?: string;
  } | null;

  @Column({ type: 'simple-json', nullable: true })
  visualization_options: {
    chart_type?: string;
    show_legend?: boolean;
    show_tooltips?: boolean;
    color_scheme?: string;
    thresholds?: Array<{ value: number; color: string; label?: string }>;
  } | null;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'simple-json', nullable: true })
  refresh_config: {
    interval_seconds?: number;
    auto_refresh?: boolean;
  } | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Index('IDX_qod_alerts_org_time', ['organization_id', 'created_at'])
@Entity('quality_alerts_advanced')
export class AdvancedQualityAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  alert_key: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ length: 20 })
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';

  @Column({ length: 30, default: 'new' })
  status: 'new' | 'acknowledged' | 'in_progress' | 'resolved' | 'closed';

  @Column({ nullable: true })
  category: string | null;

  @Column({ nullable: true })
  product_id: string | null;

  @Column({ nullable: true })
  product_sku: string | null;

  @Column({ nullable: true })
  supplier_id: string | null;

  @Column({ nullable: true })
  location_id: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  current_value: number | null;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  threshold_value: number | null;

  @Column({ type: 'simple-json', nullable: true })
  dimensions: Record<string, any> | null;

  @Column('uuid', { nullable: true })
  triggered_by_user_id: string | null;

  @Column({ nullable: true })
  acknowledged_by_user_id: string | null;

  @Column({ nullable: true })
  resolved_by_user_id: string | null;

  @Column({ nullable: true })
  triggered_at: Date | null;

  @Column({ nullable: true })
  acknowledged_at: Date | null;

  @Column({ nullable: true })
  resolved_at: Date | null;

  @Column({ nullable: true })
  expires_at: Date | null;

  @Column({ default: 0 })
  acknowledgment_count: number;

  @Column({ default: 0 })
  resolution_count: number;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[] | null;

  @Column({ type: 'simple-json', nullable: true })
  notifications: {
    channels: string[];
    recipients: string[];
    sent_at?: Date;
    sent_by?: string;
  } | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}