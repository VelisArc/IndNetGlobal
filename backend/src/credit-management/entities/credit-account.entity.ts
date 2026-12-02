import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CREDIT_ACCOUNT_STATUSES = [
  'draft',
  'active',
  'suspended',
  'closed',
] as const;
export type CreditAccountStatus = (typeof CREDIT_ACCOUNT_STATUSES)[number];

export const CREDIT_RISK_RATINGS = [
  'low',
  'medium',
  'high',
  'critical',
] as const;
export type CreditRiskRating = (typeof CREDIT_RISK_RATINGS)[number];

export const CREDIT_HOLD_STATES = ['none', 'manual_hold', 'auto_hold'] as const;
export type CreditHoldState = (typeof CREDIT_HOLD_STATES)[number];

/**
 * A customer's revolving credit account: approved limit, live exposure and
 * the current hold state. Exposure is maintained by the append-only
 * credit_transactions ledger and recomputed atomically on every movement.
 */
@Entity('credit_accounts')
@Check(
  'CHK_credit_account_status',
  "status IN ('draft','active','suspended','closed')",
)
@Check(
  'CHK_credit_account_risk',
  "risk_rating IN ('low','medium','high','critical')",
)
@Check(
  'CHK_credit_account_hold_state',
  "hold_state IN ('none','manual_hold','auto_hold')",
)
@Check(
  'CHK_credit_account_amounts',
  'credit_limit >= 0 AND current_exposure >= 0',
)
@Check('CHK_credit_account_terms', 'payment_terms_days >= 0')
@Index('UQ_credit_account_number', ['organization_id', 'account_number'], {
  unique: true,
})
@Index('UQ_credit_account_customer', ['organization_id', 'customer_id'], {
  unique: true,
})
@Index('IDX_credit_account_org_status', ['organization_id', 'status'])
@Index('IDX_credit_account_org_hold', ['organization_id', 'hold_state'])
export class CreditAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  account_number: string;

  @Column('uuid')
  customer_id: string;

  @Column({ length: 240, default: '' })
  customer_name: string;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  credit_limit: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  current_exposure: number;

  @Column({ type: 'integer', default: 30 })
  payment_terms_days: number;

  @Column({ type: 'varchar', length: 12, default: 'low' })
  risk_rating: CreditRiskRating;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: CreditAccountStatus;

  @Column({ type: 'varchar', length: 12, default: 'none' })
  hold_state: CreditHoldState;

  @Column({ type: Date, nullable: true })
  last_review_at: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
