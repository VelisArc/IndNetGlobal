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
import { EquipmentEntity } from './equipment.entity';

export enum ScheduleFrequency {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  BIWEEKLY = 'biweekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUAL = 'semi_annual',
  ANNUAL = 'annual',
  HOURLY = 'hourly',
  CUSTOM = 'custom',
}

export enum ScheduleStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

@Entity('pm_maintenance_schedules')
@Index(['equipment_id', 'status'])
@Index(['next_run_at', 'status'])
export class MaintenanceScheduleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  equipment_id: string;

  @ManyToOne(() => EquipmentEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'equipment_id' })
  equipment: EquipmentEntity;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ScheduleFrequency,
  })
  frequency: ScheduleFrequency;

  @Column({ nullable: true })
  custom_cron: string; // For custom frequency

  @Column({ nullable: true })
  interval_days: number;

  @Column({ nullable: true })
  interval_hours: number;

  @Column({ type: 'jsonb', nullable: true })
  schedule_config: {
    days_of_week?: number[]; // 0-6
    day_of_month?: number;
    month_of_year?: number;
    time_of_day: string; // HH:MM
    timezone: string;
    exclude_holidays: boolean;
    blackout_periods?: Array<{ start: string; end: string; reason: string }>;
  };

  @Column({
    type: 'enum',
    enum: ScheduleStatus,
    default: ScheduleStatus.ACTIVE,
  })
  status: ScheduleStatus;

  @Column({ type: 'jsonb', nullable: true })
  task_template: {
    title: string;
    description: string;
    type: string;
    priority: number;
    estimated_duration_hours: number;
    checklist: Array<{ id: string; item: string; required: boolean }>;
    parts_required: Array<{ part_number: string; part_name: string; quantity: number }>;
    required_skills: string[];
    assigned_team?: string;
  };

  @Column({ nullable: true })
  next_run_at: Date;

  @Column({ nullable: true })
  last_run_at: Date;

  @Column({ nullable: true })
  last_generated_task_id: string;

  @Column({ default: 0 })
  total_runs: number;

  @Column({ default: 0 })
  successful_runs: number;

  @Column({ default: 0 })
  failed_runs: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  modified_by: string;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}