import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const MRP_PLAN_STATUSES = ['pending', 'in_progress', 'completed', 'failed'] as const;
export type MRPPlanStatus = (typeof MRP_PLAN_STATUSES)[number];

export const MRP_PLAN_TYPES = ['material_requirements', 'capacity_requirements', 'sales_forecast'] as const;
export type MRPPlanType = (typeof MRP_PLAN_TYPES)[number];

@Entity('cpm_mrp_plans')
@Index('IDX_cpm_mrp_plans_org_status', ['organization_id', 'status'])
export class CPMMRPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'varchar', length: 50 })
  plan_type: MRPPlanType;

  @Column({ type: 'varchar', length: 50, default: 'pending' })
  status: MRPPlanStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  parent_plan_id: string | null;

  @Column()
  created_by: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  total_material_cost: number;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  total_capacity_hours: number;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  total_labor_hours: number;

  @Column({ type: 'json', nullable: true })
  constraints: Record<string, any> | null;

  @Column({ length: 500, nullable: true })
  description: string | null;

  @Column({ nullable: true })
  started_at: Date | null;

  @Column({ nullable: true })
  completed_at: Date | null;

  @Column({ type: 'json', nullable: true })
  results: { schedules_count: number; capacities_count: number } | null;

  @Column({ type: 'json', nullable: true })
  error_details: { message: string; stack?: string } | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}