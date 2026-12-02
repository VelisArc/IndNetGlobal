import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type DashboardType = 'executive' | 'operational' | 'procurement' | 'financial' | 'inventory';
export type ReportStatus = 'draft' | 'generating' | 'completed' | 'failed';
export type ReportFormat = 'pdf' | 'csv' | 'excel' | 'json';

@Entity('adv_analytics_dashboards')
@Index('IDX_analytics_dashboard_org_type', ['organization_id', 'dashboard_type'])
@Index('IDX_analytics_dashboard_org_default', ['organization_id', 'is_default'])
export class AnalyticsDashboard {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 200 }) name: string;
  @Column({ type: 'varchar', length: 40, default: 'executive' }) dashboard_type: DashboardType;
  @Column({ type: 'simple-json', default: '[]' }) widgets: Array<{
    id: string;
    type: string;
    title: string;
    query: Record<string, any>;
    position: { x: number; y: number; w: number; h: number };
  }>;
  @Column({ type: 'simple-json', default: '{}' }) filters: Record<string, any>;
  @Column({ default: false }) is_default: boolean;
  @Column({ default: false }) is_public: boolean;
  @Column({ length: 36, nullable: true }) created_by: string | null;
  @Column({ length: 36, nullable: true }) updated_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('analytics_dashboard_reports')
@Index('IDX_analytics_report_org_status', ['organization_id', 'status'])
@Index('IDX_analytics_report_org_created', ['organization_id', 'created_at'])
export class AnalyticsDashboardReport {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 200 }) name: string;
  @Column({ length: 100 }) report_type: string;
  @Column({ type: 'varchar', length: 20, default: 'draft' }) status: ReportStatus;
  @Column({ type: 'varchar', length: 20, default: 'pdf' }) format: ReportFormat;
  @Column({ type: 'simple-json', default: '{}' }) parameters: Record<string, any>;
  @Column({ nullable: true }) storage_path: string | null;
  @Column({ type: 'bigint', nullable: true }) file_size_bytes: number | null;
  @Column({ nullable: true }) generated_at: Date | null;
  @Column({ nullable: true }) error_message: string | null;
  @Column({ default: false }) is_scheduled: boolean;
  @Column({ length: 50, nullable: true }) cron_expression: string | null;
  @Column({ length: 36, nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('analytics_kpi_scorecards')
@Index('IDX_analytics_kpi_org_name', ['organization_id', 'kpi_name'])
@Index('IDX_analytics_kpi_org_period', ['organization_id', 'period'])
export class AnalyticsKpiScorecard {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 100 }) kpi_name: string;
  @Column({ length: 100 }) category: string;
  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 }) value: number;
  @Column({ length: 20, default: 'count' }) unit: string;
  @Column({ length: 40 }) period: string;
  @Column({ type: Date }) period_start: Date;
  @Column({ type: Date }) period_end: Date;
  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 }) target_value: number;
  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 }) variance_pct: number;
  @Column({ length: 20, nullable: true }) trend: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
