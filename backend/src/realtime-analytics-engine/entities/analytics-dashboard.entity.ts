import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum DashboardWidgetType {
  KPI = 'kpi',
  CHART = 'chart',
  MAP = 'map',
  TABLE = 'table',
  CHARTS = 'charts',
  HEATMAP = 'heatmap',
  TREemap = 'treemap',
  GANTT = 'gantt',
  SYSTEM_HEALTH = 'system_health',
  REALTIME = 'realtime',
}

@Entity('analytics_dashboards')
@Index(['organization_id'])
export class AnalyticsDashboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  layout: {
    grid_size: { cols: number; rows: number };
    widgets: Array<{
      id: string;
      type: keyof typeof DashboardWidgetType;
      position: { x: number; y: number; w: number; h: number };
      settings: Record<string, any>;
      refresh_interval_seconds?: number;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  filters: {
    default_filters: Record<string, any>;
    filter_presets?: Array<{
      name: string;
      filters: Record<string, any>;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  data_sources: Array<{
    type: 'database' | 'api' | 'stream' | 'file' | 'external';
    connection: any;
    query: string;
    refresh_schedule?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  alerts: Array<{
    condition: string;
    severity: 'info' | 'warning' | 'critical';
    recipients: string[];
    enabled: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  permissions: {
    read_groups: string[];
    write_groups: string[];
    edit_groups: string[];
  };

  @Column({ default: 0 })
  version: number;

  @Column({ type: 'timestamp', nullable: true })
  last_saved: Date;

  @Column({ type: 'jsonb', nullable: true })
  usage_stats: {
    views: number;
    last_viewed: Date;
    avg_view_duration_seconds: number;
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}