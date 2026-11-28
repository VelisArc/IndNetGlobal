import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { WorkCenter } from './work-center.entity';
import { WorkOrder } from './work-order.entity';
import { User } from '../../iam/entities/user.entity';

export enum ScheduleStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  IN_EXECUTION = 'in_execution',
  COMPLETED = 'completed',
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
}

export enum ScheduleType {
  MASTER = 'master',
  WEEKLY = 'weekly',
  DAILY = 'daily',
  SHIFT = 'shift',
  FINITE = 'finite',
  INFINITE = 'infinite',
}

@Entity('mfg_production_schedules')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'schedule_type', 'start_date'])
@Index(['work_center_id', 'start_date', 'end_date'])
export class ProductionSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  schedule_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'enum', enum: ScheduleType })
  schedule_type: ScheduleType;

  @Column({ type: 'enum', enum: ScheduleStatus, default: ScheduleStatus.DRAFT })
  status: ScheduleStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  work_center_id: string;

  @ManyToOne(() => WorkCenter, { nullable: true })
  @JoinColumn({ name: 'work_center_id' })
  work_center: WorkCenter;

  @Column({ type: 'timestamp' })
  @Index()
  start_date: Date;

  @Column({ type: 'timestamp' })
  @Index()
  end_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  published_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'jsonb', nullable: true })
  scheduling_parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  optimization_results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  total_work_orders: number;

  @Column({ type: 'int', default: 0 })
  scheduled_work_orders: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_planned_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_available_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  utilization_percentage: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ProductionScheduleEntry, (entry) => entry.schedule)
  entries: ProductionScheduleEntry[];
}

@Entity('mfg_production_schedule_entries')
@Index(['schedule_id', 'work_center_id', 'start_time'])
@Index(['work_order_id', 'operation_id'])
@Index(['organization_id', 'start_time'])
export class ProductionScheduleEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  schedule_id: string;

  @ManyToOne(() => ProductionSchedule, (s) => s.entries, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schedule_id' })
  schedule: ProductionSchedule;

  @Column({ type: 'uuid' })
  @Index()
  work_order_id: string;

  @ManyToOne(() => WorkOrder, { nullable: true })
  @JoinColumn({ name: 'work_order_id' })
  work_order: WorkOrder;

  @Column({ type: 'uuid' })
  @Index()
  operation_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  work_center_id: string;

  @ManyToOne(() => WorkCenter, { nullable: true })
  @JoinColumn({ name: 'work_center_id' })
  work_center: WorkCenter;

  @Column({ type: 'int' })
  sequence: number;

  @Column({ type: 'timestamp' })
  @Index()
  start_time: Date;

  @Column({ type: 'timestamp' })
  @Index()
  end_time: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  setup_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  run_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity: number;

  @Column({ type: 'enum', enum: ['SCHEDULED', 'DISPATCHED', 'IN_PROGRESS', 'COMPLETED', 'DELAYED', 'CANCELLED'], default: 'SCHEDULED' })
  status: string;

  @Column({ type: 'timestamp', nullable: true })
  actual_start_time: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_end_time: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_quantity: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_operator_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_operator_id' })
  assigned_operator: User;

  @Column({ type: 'jsonb', nullable: true })
  constraints: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  get duration_minutes(): number {
    return this.setup_time_minutes + this.run_time_minutes;
  }

  get is_overdue(): boolean {
    if (this.status === 'COMPLETED' || this.status === 'CANCELLED') return false;
    return new Date() > new Date(this.end_time);
  }

  get delay_minutes(): number {
    if (!this.actual_start_time || !this.actual_end_time) return 0;
    const plannedDuration = this.duration_minutes;
    const actualDuration = (new Date(this.actual_end_time).getTime() - new Date(this.actual_start_time).getTime()) / (1000 * 60);
    return Math.max(0, actualDuration - plannedDuration);
  }
}

@Entity('mfg_capacity_requirements')
@Index(['organization_id', 'work_center_id', 'period_start'])
@Index(['organization_id', 'period_start', 'period_end'])
export class CapacityRequirement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  work_center_id: string;

  @ManyToOne(() => WorkCenter)
  @JoinColumn({ name: 'work_center_id' })
  work_center: WorkCenter;

  @Column({ type: 'timestamp' })
  @Index()
  period_start: Date;

  @Column({ type: 'timestamp' })
  @Index()
  period_end: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  required_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  available_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  scheduled_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  load_percentage: number;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'jsonb', nullable: true })
  detail: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  get is_overloaded(): boolean {
    return this.load_percentage > 100;
  }

  get available_capacity_hours(): number {
    return this.available_hours - this.scheduled_hours;
  }
}