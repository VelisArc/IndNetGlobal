import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { AnalyticsPlatform } from './analytics-platform.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AnalyticsReportSchedule } from './analytics-report-schedule.entity';

export enum ReportType {
  OPERATIONAL = 'operational',
  EXECUTIVE = 'executive',
  FINANCIAL = 'financial',
  COMPLIANCE = 'compliance',
  AUDIT = 'audit',
  PERFORMANCE = 'performance',
  CUSTOM = 'custom',
  AD_HOC = 'ad_hoc',
}

export enum ReportStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
  GENERATING = 'generating',
  FAILED = 'failed',
}

export enum ReportFormat {
  PDF = 'pdf',
  EXCEL = 'excel',
  CSV = 'csv',
  HTML = 'html',
  POWERPOINT = 'powerpoint',
  WORD = 'word',
  JSON = 'json',
}

@Entity('analytics_reports')
@Index(['platformId', 'status'])
@Index(['organizationId', 'type'])
@Index(['createdById'])
export class AnalyticsReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  platformId: string;

  @ManyToOne(() => AnalyticsPlatform, (p) => p.reports, { onDelete: 'CASCADE' })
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
    enum: ReportType,
    default: ReportType.OPERATIONAL,
  })
  type: ReportType;

  @Column({
    type: 'simple-enum',
    enum: ReportStatus,
    default: ReportStatus.DRAFT,
  })
  status: ReportStatus;

  @Column({ type: 'simple-json', default: '{}' })
  structure: {
    sections: Array<{
      id: string;
      title: string;
      type: 'text' | 'chart' | 'table' | 'kpi' | 'image' | 'page_break' | 'toc';
      content: Record<string, unknown>;
      order: number;
      pageBreakBefore: boolean;
      pageBreakAfter: boolean;
    }>;
    header: { enabled: boolean; content: string; logoUrl: string | null };
    footer: { enabled: boolean; content: string; pageNumbers: boolean };
    margins: { top: number; bottom: number; left: number; right: number };
    orientation: 'portrait' | 'landscape';
    pageSize: 'A4' | 'A3' | 'Letter' | 'Legal';
  };

  @Column({ type: 'simple-json', default: '{}' })
  dataSources: Array<{
    id: string;
    name: string;
    type: string;
    query: string;
    parameters: Record<string, unknown>;
    refreshOnGenerate: boolean;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  parameters: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'date' | 'datetime' | 'select' | 'multi_select';
    label: string;
    required: boolean;
    defaultValue: unknown;
    options: Array<{ label: string; value: unknown }>;
    validation: Record<string, unknown>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  generation: {
    engine: 'puppeteer' | 'playwright' | 'wkhtmltopdf' | 'libreoffice' | 'custom';
    template: string | null;
    templateEngine: 'handlebars' | 'nunjucks' | 'ejs' | 'custom';
    timeoutMs: number;
    retries: number;
    outputFormats: ReportFormat[];
    defaultFormat: ReportFormat;
    compression: boolean;
    watermark: { enabled: boolean; text: string; opacity: number } | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  scheduling: {
    enabled: boolean;
    timezone: string;
    schedules: string[]; // References to AnalyticsReportSchedule IDs
  };

  @Column({ type: 'simple-json', default: '{}' })
  distribution: {
    channels: Array<{
      type: 'email' | 'webhook' | 'sftp' | 's3' | 'sharepoint' | 'custom';
      config: Record<string, unknown>;
      formats: ReportFormat[];
      recipients: Array<{ type: 'user' | 'team' | 'role' | 'email'; identifier: string }>;
      condition: string | null;
    }>;
    retryPolicy: { maxRetries: number; backoffMs: number };
  };

  @Column({ type: 'simple-json', default: '{}' })
  sharing: {
    isPublic: boolean;
    accessLevel: 'view' | 'download' | 'schedule';
    sharedWithUsers: Array<{ userId: string; permission: 'view' | 'download' | 'schedule' }>;
    sharedWithTeams: Array<{ teamId: string; permission: 'view' | 'download' | 'schedule' }>;
    embedToken: string | null;
    allowAnnotations: boolean;
    allowComments: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      changelog: string;
      createdAt: string;
      createdBy: string;
      isActive: boolean;
      snapshot: Record<string, unknown>;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    generationCount: number;
    lastGeneratedAt: string | null;
    lastGeneratedBy: string | null;
    averageGenerationTimeMs: number;
    totalSizeBytes: number;
    downloadCount: number;
    viewCount: number;
    errorCount: number;
    lastError: string | null;
  };

  @OneToMany(() => AnalyticsReportSchedule, (schedule) => schedule.report)
  schedules: AnalyticsReportSchedule[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}