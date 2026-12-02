import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const MAINTENANCE_PLAN_TYPES = [
  'calendar',
  'meter',
  'condition',
] as const;
export type MaintenancePlanType = (typeof MAINTENANCE_PLAN_TYPES)[number];

export const PLAN_FREQUENCIES = [
  'weekly',
  'monthly',
  'quarterly',
  'half_yearly',
  'yearly',
] as const;
export type PlanFrequency = (typeof PLAN_FREQUENCIES)[number];

export const FREQUENCY_DAYS: Record<PlanFrequency, number> = {
  weekly: 7,
  monthly: 30,
  quarterly: 90,
  half_yearly: 182,
  yearly: 365,
};

@Entity('maintenance_plans')
@Check(
  'CHK_maintenance_plan_type',
  "plan_type IN ('calendar','meter','condition')",
)
@Check('CHK_maintenance_plan_freq', "frequency IN ('weekly','monthly','quarterly','half_yearly','yearly')")
@Check('CHK_maintenance_plan_interval', 'interval_days >= 1')
@Check('CHK_maintenance_plan_meter', 'meter_interval_hours >= 0')
@Index('UQ_maintenance_plan_asset', ['organization_id', 'asset_id', 'plan_type', 'title'], {
  unique: true,
})
export class MaintenancePlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  asset_id: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'varchar', length: 20, default: 'calendar' })
  plan_type: MaintenancePlanType;

  @Column({ type: 'varchar', length: 20, default: 'monthly' })
  frequency: PlanFrequency;

  @Column({ type: 'int', default: 30 })
  interval_days: number;

  @Column({ type: 'int', default: 0 })
  meter_interval_hours: number;

  @Column({ type: 'text', default: '' })
  checklist_json: string;

  @Column({ length: 200, default: '' })
  trade: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  estimated_cost: number;

  @Column({ type: Date, nullable: true })
  last_performed_on: Date | null;

  @Column({ type: 'int', default: 0 })
  last_performed_meter: number;

  @Column({ type: Date, nullable: true })
  next_due_on: Date | null;

  @Column({ type: 'int', default: 0 })
  next_due_meter: number;

  @Column({ default: true })
  is_active: boolean;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
