import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Tenant } from './tenant.entity';

export enum TenantUsageMetricType {
  USERS = 'users',
  STORAGE = 'storage',
  API_CALLS = 'api_calls',
  WEBHOOKS = 'webhooks',
  INTEGRATIONS = 'integrations',
  CUSTOM_DOMAINS = 'custom_domains',
  TEAMS = 'teams',
  PROJECTS = 'projects',
  FILE_UPLOADS = 'file_uploads',
  FILE_SIZE = 'file_size',
  CONCURRENT_JOBS = 'concurrent_jobs',
  EMAILS_SENT = 'emails_sent',
  SMS_SENT = 'sms_sent',
  PUSH_NOTIFICATIONS = 'push_notifications',
  AI_TOKENS = 'ai_tokens',
  BANDWIDTH = 'bandwidth',
  COMPUTE_HOURS = 'compute_hours',
  CUSTOM = 'custom',
}

@Entity('tenant_usage')
@Index(['tenant_id', 'metric_type'])
@Index(['tenant_id', 'period_start', 'period_end'])
@Index(['tenant_id', 'metric_type', 'period_start'], { unique: true })
export class TenantUsage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  tenant_id: string;

  @ManyToOne(() => Tenant)
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;

  @Column({
    type: 'enum',
    enum: TenantUsageMetricType,
  })
  metric_type: TenantUsageMetricType;

  @Column({ type: 'bigint', default: 0 })
  value: number; // Current value

  @Column({ type: 'bigint', default: 0 })
  peak_value: number; // Peak value in period

  @Column({ type: 'bigint', default: 0 })
  total_value: number; // Cumulative total

  @Column({ nullable: true })
  period_start: Date;

  @Column({ nullable: true })
  period_end: Date;

  @Column({ length: 20, nullable: true })
  period_type: string; // 'hour', 'day', 'week', 'month', 'quarter', 'year'

  @Column({ type: 'bigint', default: 0 })
  limit_value: number; // Configured limit

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  utilization_percentage: number; // value / limit * 100

  @Column({ type: 'boolean', default: false })
  limit_exceeded: boolean;

  @Column({ nullable: true })
  limit_exceeded_at: Date;

  @Column({ type: 'int', default: 0 })
  limit_exceeded_count: number;

  @Column('simple-json', { nullable: true })
  breakdown: Record<string, number>; // Breakdown by category (e.g., by user, by endpoint)

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}