import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CREDIT_POLICY_STATUSES = ['draft', 'active', 'inactive'] as const;
export type CreditPolicyStatus = (typeof CREDIT_POLICY_STATUSES)[number];

/**
 * Organisation-level credit policy: when to auto-hold an account, when a
 * limit review is mandatory and the default currency/terms for new accounts.
 */
@Entity('credit_policies')
@Check('CHK_credit_policy_status', "status IN ('draft','active','inactive')")
@Check(
  'CHK_credit_policy_thresholds',
  'auto_hold_threshold_pct > 0 AND auto_hold_threshold_pct <= 100 AND review_required_over_pct >= auto_hold_threshold_pct',
)
@Check('CHK_credit_policy_grace', 'grace_days >= 0')
@Index('IDX_credit_policy_org_status', ['organization_id', 'status'])
export class CreditPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 240 })
  name: string;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  /** Utilization (%) at which an account is automatically placed on hold. */
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 90 })
  auto_hold_threshold_pct: number;

  /** Utilization (%) at which a limit review becomes mandatory. */
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  review_required_over_pct: number;

  @Column({ type: 'integer', default: 0 })
  grace_days: number;

  @Column({ type: 'integer', default: 30 })
  default_payment_terms_days: number;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: CreditPolicyStatus;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
