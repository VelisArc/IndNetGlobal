import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CAPACITY_STATUS = ['available', 'constrained', 'bottleneck', 'excess'] as const;
export type CapacityStatus = (typeof CAPACITY_STATUS)[number];

export const RESOURCE_TYPES = ['machine', 'labor', 'floor_space', 'energy', 'raw_material'] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

@Entity('cpm_capacity_plans')
@Index('IDX_cpm_capacity_org_resource', ['organization_id', 'resource_id'])
@Index('IDX_cpm_capacity_date_range', ['organization_id', 'period_start', 'period_end'])
export class CPMCapacityPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'varchar', length: 50 })
  resource_id: string;

  @Column({ type: 'varchar', length: 50 })
  resource_type: ResourceType;

  @Column({ length: 200 })
  resource_name: string;

  @Column({ type: 'varchar', length: 50 })
  status: CapacityStatus;

  @Column()
  period_start: Date;

  @Column()
  period_end: Date;

  @Column('decimal', { precision: 10, scale: 4, default: 0 })
  capacity_hours: number;

  @Column('decimal', { precision: 10, scale: 4, default: 0 })
  used_hours: number;

  @Column('decimal', { precision: 10, scale: 4, default: 0 })
  available_hours: number;

  @Column('decimal', { precision: 10, scale: 4, default: 0 })
  utilization_rate: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  efficiency_percent: number;

  @Column({ type: 'json', nullable: true })
  constraints: Record<string, any> | null;

  @Column({ type: 'json', nullable: true })
  breakdowns: Record<string, any>[] | null;

  @Column({ nullable: true })
  next_maintenance_date: Date | null;

  @Column('decimal', { precision: 10, scale: 4, default: 0 })
  planned_downtime_hours: number;

  @Column('decimal', { precision: 10, scale: 4, default: 0 })
  unplanned_downtime_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  cost_per_hour: number;

  @Column('decimal', { precision: 14, scale: 4, default: 0 })
  total_cost: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}