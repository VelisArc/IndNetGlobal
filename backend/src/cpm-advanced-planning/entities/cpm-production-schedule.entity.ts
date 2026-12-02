import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SCHEDULE_STATUS = ['scheduled', 'in_progress', 'completed', 'cancelled', 'delayed'] as const;
export type ScheduleStatus = (typeof SCHEDULE_STATUS)[number];

export const SCHEDULE_PRIORITY = ['low', 'normal', 'high', 'critical'] as const;
export type SchedulePriority = (typeof SCHEDULE_PRIORITY)[number];

@Entity('cpm_production_schedules')
@Index('IDX_cpm_schedules_org_item', ['organization_id', 'item_id'])
@Index('IDX_cpm_schedules_status', ['organization_id', 'status'])
export class CPMProductionSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  item_id: string;

  @Column({ length: 100 })
  sku: string;

  @Column({ length: 300, nullable: true })
  item_name?: string;

  @Column({ type: 'varchar', length: 50, default: 'scheduled' })
  status: ScheduleStatus;

  @Column({ type: 'timestamp' })
  scheduled_start: Date;

  @Column({ type: 'timestamp' })
  scheduled_end: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_start?: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  actual_end?: Date | null;

  @Column({ type: 'decimal', precision: 15, scale: 4 })
  planned_quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  produced_quantity?: number | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 98.5 })
  yield_target: number;

  @Column({ type: 'integer', default: 30 })
  setup_time: number;

  @Column({ type: 'integer', default: 0 })
  run_time: number;

  @Column({ type: 'integer', default: 15 })
  teardown_time: number;

  @Column({ type: 'integer', default: 0 })
  total_time: number;

  @Column({ length: 100 })
  machine_id: string;

  @Column({ length: 100, nullable: true })
  workcenter_id?: string;

  @Column({ type: 'varchar', length: 50, default: 'normal' })
  priority: SchedulePriority;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  lot_size?: number | null;

  @Column({ length: 100, nullable: true })
  bottleneck_step?: string | null;

  @Column({ length: 50, nullable: true })
  operation_sequence?: string;

  @Column({ length: 100, nullable: true })
  routing_id?: string;

  @Column({ length: 100, nullable: true })
  parent_job_id?: string;

  @Column({ type: 'json', nullable: true })
  constraints?: Record<string, any> | null;

  @Column({ type: 'simple-array', nullable: true })
  dependencies?: string[] | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  progress: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  efficiency: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  scrap_rate: number;

  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 14, scale: 4, nullable: true })
  actual_cost?: number | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @Column()
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}