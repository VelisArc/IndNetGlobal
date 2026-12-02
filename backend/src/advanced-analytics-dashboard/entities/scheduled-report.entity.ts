import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
} from 'typeorm';

@Entity('analytics_scheduled_reports')
@Index(['organization_id'])
@Index(['dashboard_id'])
@Index(['status'])
@Index(['next_run_at'])
export class ScheduledReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  dashboard_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['cron', 'daily', 'weekly', 'monthly', 'hourly'],
  })
  schedule_type: string;

  @Column({ type: 'jsonb' })
  schedule: {
    cron_expression?: string;
    hour?: number;
    minute?: number;
    day_of_week?: number;
    day_of_month?: number;
    month?: number;
    timezone?: string;
  };

  @Column({
    type: 'enum',
    enum: ['pdf', 'csv', 'xlsx', 'json'],
    default: 'pdf',
  })
  format: string;

  @Column({ default: true })
  include_data: boolean;

  @Column({ type: 'simple-array', nullable: true })
  recipients: string[];

  @Column({
    type: 'enum',
    enum: ['draft', 'active', 'paused', 'running', 'completed', 'failed'],
    default: 'draft',
  })
  status: string;

  @Column({ default: 'UTC' })
  timezone: string;

  @Column({ nullable: true })
  last_run_at: Date;

  @Column({ nullable: true })
  next_run_at: Date;

  @Column({ default: 0 })
  run_count: number;

  @Column({ default: 0 })
  success_count: number;

  @Column({ default: 0 })
  failure_count: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @Column({ nullable: true })
  timezone: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}