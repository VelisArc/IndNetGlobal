import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FACILITY_PM_FREQUENCY = [
  'daily',
  'weekly',
  'monthly',
  'quarterly',
  'biannual',
  'annual',
] as const;
export type FacilityPmFrequency = (typeof FACILITY_PM_FREQUENCY)[number];

export const FACILITY_PM_STATUS = ['active', 'paused', 'completed', 'cancelled'] as const;
export type FacilityPmStatus = (typeof FACILITY_PM_STATUS)[number];

/** A preventive maintenance schedule for a facility asset. */
@Entity('facility_preventive_maintenance')
@Check(
  "CHK_facility_pm_frequency",
  "frequency IN ('daily','weekly','monthly','quarterly','biannual','annual')",
)
@Check(
  "CHK_facility_pm_status",
  "status IN ('active','paused','completed','cancelled')",
)
@Index('IDX_facility_pm_org_asset', ['organization_id', 'asset_id'])
@Index('IDX_facility_pm_org_status', ['organization_id', 'status'])
@Index('IDX_facility_pm_next_due', ['organization_id', 'next_due_date'])
export class FacilityPreventiveMaintenance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  plan_name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column('uuid')
  asset_id: string;

  @Column({ type: 'varchar', length: 20 })
  frequency: FacilityPmFrequency;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: FacilityPmStatus;

  @Column({ type: Date, nullable: true })
  last_due_date: Date | null;

  @Column({ type: Date, nullable: true })
  next_due_date: Date | null;

  @Column({ type: Date, nullable: true })
  last_completed_date: Date | null;

  @Column({ type: 'integer', default: 0 })
  completion_count: number;

  @Column({ type: 'text', default: '' })
  procedure: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
