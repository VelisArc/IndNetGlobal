import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ReportScheduleFrequency } from '../embedded-reporting-enums';

/**
 * A schedule attached to a report definition that triggers automatic
 * generation and delivery on a cron-like cadence.
 */
@Entity('embedded_report_schedules')
@Index(['report_id'])
@Index(['organization_id', 'is_active'])
@Index(['next_run_at'])
export class ReportSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'report_id', type: 'uuid' })
  report_id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({
    type: 'enum',
    enum: ReportScheduleFrequency,
  })
  frequency: ReportScheduleFrequency;

  @Column({ name: 'cron_expression', length: 100 })
  cron_expression: string;

  @Column({ name: 'timezone', length: 80, default: 'UTC' })
  timezone: string;

  @Column({ name: 'next_run_at', type: 'timestamptz' })
  next_run_at: Date;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
