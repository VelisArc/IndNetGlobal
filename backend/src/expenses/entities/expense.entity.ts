import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const EXPENSE_CATEGORIES = [
  'travel',
  'transport',
  'accommodation',
  'meals',
  'communication',
  'office_supplies',
  'software',
  'training',
  'client_entertainment',
  'medical',
  'fuel',
  'courier',
  'other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const POLICY_LIMIT_PERIODS = ['per_claim', 'per_day', 'per_month'] as const;
export type PolicyLimitPeriod = (typeof POLICY_LIMIT_PERIODS)[number];

export const CLAIM_STATUSES = [
  'draft',
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'reimbursed',
  'cancelled',
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const CLAIM_TRANSITIONS: Record<ClaimStatus, ClaimStatus[]> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['under_review', 'cancelled'],
  under_review: ['approved', 'rejected'],
  approved: ['reimbursed'],
  rejected: [],
  reimbursed: [],
  cancelled: [],
};

export function claimTransitionAllowed(
  from: ClaimStatus,
  to: ClaimStatus,
): boolean {
  return CLAIM_TRANSITIONS[from].includes(to);
}

@Entity('expense_policies')
@Check(
  'CHK_expense_policy_period',
  `limit_period IN (${POLICY_LIMIT_PERIODS.map((p) => `'${p}'`).join(',')})`,
)
@Check('CHK_expense_policy_limit', 'limit_amount >= 0')
@Index('UQ_expense_policy_category', ['organization_id', 'category'], {
  unique: true,
})
export class ExpensePolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  policy_number: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 40 })
  category: ExpenseCategory | string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  limit_amount: number;

  @Column({ type: 'varchar', length: 20, default: 'per_claim' })
  limit_period: PolicyLimitPeriod | string;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ default: true })
  requires_receipt: boolean;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  auto_approve_below: number | null;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('expense_claims')
@Check(
  'CHK_expense_claim_status',
  `status IN (${CLAIM_STATUSES.map((s) => `'${s}'`).join(',')})`,
)
@Check('CHK_expense_claim_total', 'total_amount >= 0')
@Index('UQ_expense_claim_number', ['organization_id', 'claim_number'], {
  unique: true,
})
@Index('IDX_expense_claims_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_expense_claims_claimant', ['organization_id', 'claimant_id'])
export class ExpenseClaim {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  claim_number: string;

  @Column({ length: 250 })
  title: string;

  @Column({ length: 40, nullable: true })
  category: string | null;

  @Column({ type: 'text', default: '' })
  purpose: string;

  @Column('uuid', { nullable: true })
  claimant_id: string | null;

  @Column({ length: 200, default: '' })
  claimant_name: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ length: 100, nullable: true })
  cost_center: string | null;

  @Column({ type: Date, nullable: true })
  trip_start: string | null;

  @Column({ type: Date, nullable: true })
  trip_end: string | null;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  total_amount: number;

  @Column({ type: 'int', default: 0 })
  item_count: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: ClaimStatus;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ nullable: true })
  submitted_at: Date | null;

  @Column('uuid', { nullable: true })
  reviewed_by: string | null;

  @Column({ length: 200, default: '' })
  reviewed_by_name: string;

  @Column({ nullable: true })
  reviewed_at: Date | null;

  @Column({ type: 'text', default: '' })
  decision_notes: string;

  @Column({ type: 'text', default: '' })
  rejection_reason: string;

  @Column({ nullable: true })
  reimbursed_at: Date | null;

  @Column({ length: 120, default: '' })
  reimbursement_reference: string;

  @Column({ length: 40, default: '' })
  payment_method: string;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export const EXPENSE_ITEM_FLAGS = [
  'within_policy',
  'over_limit',
  'missing_receipt',
] as const;
export type ExpenseItemFlag = (typeof EXPENSE_ITEM_FLAGS)[number];

@Entity('expense_items')
@Check(
  'CHK_expense_item_flag',
  `policy_flag IN (${EXPENSE_ITEM_FLAGS.map((f) => `'${f}'`).join(',')})`,
)
@Check('CHK_expense_item_amount', 'amount > 0')
@Index('IDX_expense_items_claim', ['organization_id', 'claim_id'])
export class ExpenseItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  claim_id: string;

  @Column({ type: 'varchar', length: 40 })
  category: ExpenseCategory | string;

  @Column({ length: 300, default: '' })
  description: string;

  @Column({ length: 200, default: '' })
  merchant: string;

  @Column({ type: Date, nullable: true })
  spent_at: string | null;

  @Column('decimal', { precision: 15, scale: 2 })
  amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  policy_limit_amount: number | null;

  @Column({ type: 'varchar', length: 20, default: 'within_policy' })
  policy_flag: ExpenseItemFlag | string;

  @Column({ length: 500, default: '' })
  receipt_file_url: string;

  @Column({ length: 300, default: '' })
  receipt_file_name: string;

  @Column({ length: 100, default: '' })
  receipt_mime_type: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
