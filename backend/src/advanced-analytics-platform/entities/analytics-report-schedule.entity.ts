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
import { AnalyticsReport } from './analytics-report.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ScheduleFrequency {
  MINUTELY = 'minutely',
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
  CRON = 'cron',
}

export enum ScheduleStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  DISABLED = 'disabled',
}

@Entity('analytics_report_schedules')
@Index(['reportId', 'status'])
@Index(['organizationId', 'status'])
@Index(['nextRunAt'])
export class AnalyticsReportSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  reportId: string;

  @ManyToOne(() => AnalyticsReport, (r) => r.schedules, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'report_id' })
  report: AnalyticsReport;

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

  @Column({
    type: 'simple-enum',
    enum: ScheduleFrequency,
    default: ScheduleFrequency.DAILY,
  })
  frequency: ScheduleFrequency;

  @Column({ type: 'text', nullable: true })
  cronExpression: string;

  @Column({ type: 'simple-json', default: '{}' })
  scheduleConfig: {
    timezone: string;
    startDate: string | null;
    endDate: string | null;
    daysOfWeek: number[];
    dayOfMonth: number;
    weekOfMonth: number;
    monthOfYear: number;
    hour: number;
    minute: number;
    skipHolidays: boolean;
    holidayCalendar: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  parameters: Record<string, unknown>;

  @Column({
    type: 'simple-enum',
    enum: ScheduleStatus,
    default: ScheduleStatus.ACTIVE,
  })
  status: ScheduleStatus;

  @Column({ type: 'simple-json', default: '{}' })
  output: {
    formats: Array<'pdf' | 'excel' | 'csv' | 'html' | 'powerpoint' | 'word' | 'json'>;
    fileNameTemplate: string;
    includeTimestamp: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  distribution: {
    channels: Array<{
      type: 'email' | 'webhook' | 'sftp' | 's3' | 'sharepoint' | 'custom';
      config: Record<string, unknown>;
      recipients: Array<{ type: 'user' | 'team' | 'role' | 'email'; identifier: string }>;
    }>;
    retryPolicy: { maxRetries: number; backoffMs: number };
  };

  @Column({ type: Date, nullable: true })
  nextRunAt: Date;

  @Column({ type: Date, nullable: true })
  lastRunAt: Date;

  @Column({ type: 'simple-json', default: '{}' })
  lastRun: {
    status: 'success' | 'failed' | 'partial';
    startedAt: string;
    completedAt: string | null;
    durationMs: number;
    outputFiles: Array<{ format: string; url: string; sizeBytes: number }>;
    error: string | null;
    recordsProcessed: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  statistics: {
    totalRuns: number;
    successfulRuns: number;
    failedRuns: number;
    averageDurationMs: number;
    lastFailureAt: string | null;
    lastFailureReason: string | null;
    consecutiveFailures: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  notifications: {
    onSuccess: boolean;
    onFailure: boolean;
    onPartial: boolean;
    channels: string[];
    customMessage: string | null;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}