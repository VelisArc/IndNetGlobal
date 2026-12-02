import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import { COMMISSION_BASES, QUOTA_PERIODS } from './commission.types';

export type CommissionBasis = (typeof COMMISSION_BASES)[number];
export type QuotaPeriod = (typeof QUOTA_PERIODS)[number];

/**
 * A compensation plan that maps closed-won business to commission.
 *
 * `basis` decides which revenue the tiers apply to, `quota_amount` is the
 * attainment denominator and `is_default` marks the plan applied to users that
 * have no explicit assignment.
 */
@Entity('commission_plans')
@Check(
  'CHK_commission_plan_basis',
  "basis IN ('gross_revenue','weighted_revenue','pipeline_value')",
)
@Check('CHK_commission_plan_quota', 'quota_amount >= 0')
@Index('UQ_commission_plan_org_name', ['organization_id', 'name'], { unique: true })
@Index('IDX_commission_plan_org', ['organization_id', 'is_active'])
export class CommissionPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  /** What the tiers are applied to. */
  @Column({ type: 'varchar', length: 20, default: 'gross_revenue' })
  basis: CommissionBasis;

  @Column({ type: 'varchar', length: 20, default: 'monthly' })
  quota_period: QuotaPeriod;

  /** Attainment denominator for the plan's period. */
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  quota_amount: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: Date, nullable: true })
  effective_from: string | null;

  @Column({ type: Date, nullable: true })
  effective_to: string | null;

  /** Claw-back window: how long a payout stays recoverable. */
  @Column({ type: 'int', default: 90 })
  clawback_window_days: number;

  @Column({ length: 64, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
