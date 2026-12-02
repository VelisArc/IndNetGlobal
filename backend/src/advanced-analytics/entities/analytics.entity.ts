import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export type DashboardType = 'executive' | 'operational' | 'financial' | 'procurement' | 'inventory';
export type ReportStatus = 'draft' | 'generated' | 'failed' | 'scheduled';
export type ReportFormat = 'pdf' | 'csv' | 'excel' | 'json';

@Entity('adv_analytics_dashboards')
@Index(['organization_id', 'dashboard_type'])
@Index(['organization_id', 'is_default'])
export class AnalyticsDashboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200, nullable: false })
  name: string;

  @Column({ type: 'varchar', length: 40, nullable: false, default: 'executive' })
  dashboard_type: DashboardType;

  @Column({ type: 'simple-json', nullable: false, default: '[]' })
  widgets: Record<string, any>[];

  @Column({ type: 'simple-json', nullable: true, default: '{}' })
  filters: Record<string, any>;

  @Column({ type: 'boolean', nullable: false, default: false })
  is_default: boolean;

  @Column({ type: 'boolean', nullable: false, default: false })
  is_public: boolean;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('adv_analytics_reports')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'created_at'])
export class AnalyticsReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'varchar', length: 200, nullable: false })
  name: string;

  @Column({ type: 'varchar', length: 100, nullable: false })
  report_type: string;

  @Column({ type: 'varchar', length: 20, nullable: false, default: 'draft' })
  status: ReportStatus;

  @Column({ type: 'varchar', length: 20, nullable: false, default: 'pdf' })
  format: ReportFormat;

  @Column({ type: 'simple-json', nullable: true, default: '{}' })
  parameters: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  storage_path: string | null;

  @Column({ type: 'bigint', nullable: true })
  file_size_bytes: number;

  @Column({ type: Date, nullable: true })
  generated_at: Date | null;

  @Column({ type: 'text', nullable: true })
  error_message: string | null;

  @Column({ type: 'boolean', nullable: false, default: false })
  is_scheduled: boolean;

  @Column({ type: 'varchar', length: 50, nullable: true })
  cron_expression: string | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('analytics_kpi_scorecards')
@Index(['organization_id', 'kpi_name'])
@Index(['organization_id', 'period'])
export class AnalyticsKpiScorecard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'varchar', length: 100, nullable: false })
  kpi_name: string;

  @Column({ type: 'varchar', length: 100, nullable: false })
  category: string;

  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 })
  value: number;

  @Column({ type: 'varchar', length: 20, nullable: false, default: 'count' })
  unit: string;

  @Column({ type: 'varchar', length: 40, nullable: false })
  period: string;

  @Column({ type: Date, nullable: false })
  period_start: string;

  @Column({ type: Date, nullable: false })
  period_end: string;

  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 })
  target_value: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  variance_pct: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  trend: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
