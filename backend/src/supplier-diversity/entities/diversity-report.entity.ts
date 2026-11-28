import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ReportType {
  EXECUTIVE_SUMMARY = 'executive_summary',
  DETAILED_ANALYSIS = 'detailed_analysis',
  COMPLIANCE = 'compliance',
  BOARD_PRESENTATION = 'board_presentation',
  EXTERNAL_DISCLOSURE = 'external_disclosure',
  SUPPLIER_SCORECARD = 'supplier_scorecard',
  TIER2_REPORT = 'tier2_report',
  CUSTOM = 'custom',
}

export enum ReportFormat {
  PDF = 'pdf',
  EXCEL = 'excel',
  POWERPOINT = 'powerpoint',
  HTML = 'html',
  JSON = 'json',
}

export enum ReportStatus {
  DRAFT = 'draft',
  GENERATING = 'generating',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

@Entity('diversity_reports')
@Index(['organization_id', 'status'])
@Index(['report_type', 'period_start', 'period_end'])
@Index(['generated_by'])
export class DiversityReportEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({
    type: 'enum',
    enum: ReportType,
  })
  report_type: ReportType;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column()
  period_start: Date;

  @Column()
  period_end: Date;

  @Column({
    type: 'enum',
    enum: ReportFormat,
    default: ReportFormat.PDF,
  })
  format: ReportFormat;

  @Column({
    type: 'enum',
    enum: ReportStatus,
    default: ReportStatus.DRAFT,
  })
  status: ReportStatus;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    include_tier1: boolean;
    include_tier2: boolean;
    include_subcontracting: boolean;
    categories: string[];
    metrics: string[];
    visualizations: string[];
    filters: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  data_snapshot: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  key_findings: Array<{
    title: string;
    description: string;
    metric_value: number;
    comparison: 'increase' | 'decrease' | 'stable';
    significance: 'high' | 'medium' | 'low';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  recommendations: Array<{
    priority: 'critical' | 'high' | 'medium' | 'low';
    title: string;
    description: string;
    expected_impact: string;
    effort: 'low' | 'medium' | 'high';
    owner: string;
    due_date: Date;
  }>;

  @Column({ nullable: true })
  file_url: string;

  @Column({ length: 100, nullable: true })
  file_hash: string;

  @Column({ type: 'uuid', nullable: true })
  generated_by: string;

  @Column({ nullable: true })
  generated_at: Date;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}