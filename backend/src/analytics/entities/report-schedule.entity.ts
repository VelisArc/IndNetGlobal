import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { ScheduleFrequency } from '../../operations/entities/operation-schedule.entity';

@Entity('analytics_report_schedules')
@Index('UQ_report_schedule_request', ['organization_id', 'request_id'], { unique: true })
@Index('IDX_report_schedule_due', ['enabled', 'next_due_at', 'retry_after'])
@Index('IDX_report_schedule_definition', ['organization_id', 'definition_id', 'archived'])
export class ReportSchedule {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') definition_id: string;
  @Column('uuid') owner_id: string;
  @Column('uuid') request_id: string;
  @Column({ length: 64, select: false }) request_hash: string;
  @Column('varchar', { length: 20 }) frequency: ScheduleFrequency;
  @Column() next_due_at: Date;
  @Column() anchor_day: number;
  @Column({ default: true }) enabled: boolean;
  @Column({ default: false }) archived: boolean;
  @Column({ default: 1 }) version: number;
  @Column({ type: Date, nullable: true }) retry_after: Date | null;
  @Column({ default: 0 }) failure_count: number;
  @Column({ type: Date, nullable: true }) last_generated_at: Date | null;
  @Column('varchar', { length: 100, nullable: true }) last_error: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('analytics_report_schedule_runs')
@Index('UQ_report_schedule_occurrence', ['schedule_id', 'scheduled_at'], { unique: true })
@Index('IDX_report_schedule_run_history', ['organization_id', 'schedule_id', 'created_at'])
@Index('IDX_report_schedule_snapshot', ['organization_id', 'snapshot_id'])
export class ReportScheduleRun {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') schedule_id: string;
  @Column() scheduled_at: Date;
  @Column('uuid') snapshot_id: string;
  @Column({ default: 0 }) skipped: number;
  @CreateDateColumn() created_at: Date;
}
