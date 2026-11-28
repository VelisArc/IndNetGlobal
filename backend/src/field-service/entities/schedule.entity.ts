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
import { Organization } from '../../iam/entities/organization.entity';
import { Technician } from './technician.entity';
import { WorkOrder } from './work-order.entity';

export enum ScheduleStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum ScheduleType {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  CUSTOM = 'custom',
  RECURRING = 'recurring',
}

@Entity('field_schedules')
@Index(['organization_id', 'technician_id'])
@Index(['organization_id', 'date'])
@Index(['organization_id', 'status'])
@Index(['technician_id', 'date', 'status'])
export class Schedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  technician_id: string;

  @ManyToOne(() => Technician)
  @JoinColumn({ name: 'technician_id' })
  technician: Technician;

  @Column()
  date: Date; // Date for daily schedules, start date for recurring

  @Column({ nullable: true })
  end_date: Date; // For recurring schedules

  @Column({
    type: 'enum',
    enum: ScheduleType,
    default: ScheduleType.DAILY,
  })
  type: ScheduleType;

  @Column({
    type: 'enum',
    enum: ScheduleStatus,
    default: ScheduleStatus.DRAFT,
  })
  status: ScheduleStatus;

  @Column('simple-json', { nullable: true })
  recurrence: {
    frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
    interval: number; // Every N days/weeks/months
    days_of_week?: number[]; // For weekly (0-6)
    day_of_month?: number; // For monthly
    month_of_year?: number; // For yearly
    occurrences?: number; // End after N occurrences
    end_date?: Date; // Or end by date
    exceptions?: Date[]; // Dates to skip
  };

  @Column('simple-json')
  shifts: Array<{
    id: string;
    start_time: string; // HH:mm
    end_time: string; // HH:mm
    break_start?: string;
    break_end?: string;
    work_order_id?: string;
    task_type?: string;
    location?: {
      name: string;
      address: string;
      latitude: number;
      longitude: number;
    };
    travel_time_minutes?: number;
    buffer_time_minutes?: number;
    status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';
    notes?: string;
  }>;

  @Column({ type: 'int', default: 0 })
  total_scheduled_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_worked_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_travel_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_break_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  utilization_percentage: number;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}