import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Supplier rebate and deduction management.
 *
 * A rebate programme is a negotiated agreement with a supplier. Eligible
 * spending is recorded as an append-only transaction ledger, turned into
 * period accruals, claimed from the supplier and finally settled. Chargebacks
 * cover the opposite direction: money the buyer deducts or recovers from a
 * supplier for short-payments, price variance, quality or freight.
 */

export const REBATE_PROGRAM_TYPES = [
  'volume',
  'growth',
  'loyalty',
  'prompt_payment',
  'mixed',
] as const;
export type RebateProgramType = (typeof REBATE_PROGRAM_TYPES)[number];

export const REBATE_CALC_BASIS = [
  'purchases',
  'receipts',
  'invoices',
  'payments',
  'manual',
] as const;
export type RebateCalcBasis = (typeof REBATE_CALC_BASIS)[number];

export const REBATE_TIER_MODES = ['marginal', 'cumulative', 'flat'] as const;
export type RebateTierMode = (typeof REBATE_TIER_MODES)[number];

export const REBATE_SCOPES = ['all', 'supplier', 'product', 'category'] as const;
export type RebateScope = (typeof REBATE_SCOPES)[number];

export const REBATE_PERIOD_TYPES = ['monthly', 'quarterly', 'annual'] as const;
export type RebatePeriodType = (typeof REBATE_PERIOD_TYPES)[number];

export const REBATE_PROGRAM_STATUSES = [
  'draft',
  'active',
  'suspended',
  'expired',
  'terminated',
] as const;
export type RebateProgramStatus = (typeof REBATE_PROGRAM_STATUSES)[number];

export const REBATE_TRANSACTION_STATUSES = [
  'eligible',
  'excluded',
  'reversed',
] as const;
export type RebateTransactionStatus = (typeof REBATE_TRANSACTION_STATUSES)[number];

export const REBATE_ACCRUAL_STATUSES = [
  'draft',
  'posted',
  'claimed',
  'settled',
  'reversed',
] as const;
export type RebateAccrualStatus = (typeof REBATE_ACCRUAL_STATUSES)[number];

export const REBATE_CLAIM_STATUSES = [
  'draft',
  'submitted',
  'under_review',
  'approved',
  'partially_approved',
  'rejected',
  'settled',
  'cancelled',
] as const;
export type RebateClaimStatus = (typeof REBATE_CLAIM_STATUSES)[number];

export const CHARGEBACK_REASON_CODES = [
  'short_payment',
  'price_variance',
  'quality_deduction',
  'freight_deduction',
  'promotional_deduction',
  'duplicate_invoice',
  'unauthorized_charge',
  'damage',
  'late_delivery',
  'other',
] as const;
export type ChargebackReasonCode = (typeof CHARGEBACK_REASON_CODES)[number];

export const CHARGEBACK_STATUSES = [
  'open',
  'investigating',
  'approved',
  'rejected',
  'partially_recovered',
  'recovered',
  'written_off',
] as const;
export type ChargebackStatus = (typeof CHARGEBACK_STATUSES)[number];

export const CHARGEBACK_SOURCE_TYPES = [
  'invoice',
  'payment',
  'receipt',
  'manual',
] as const;
export type ChargebackSourceType = (typeof CHARGEBACK_SOURCE_TYPES)[number];

export interface RebateTierBreakdown {
  tier_id: string | null;
  tier_order: number;
  threshold_from: number;
  threshold_to: number | null;
  rate_percent: number;
  taxable_amount: number;
  rate_amount: number;
  flat_amount: number;
  earned_amount: number;
}

export interface RebateCalculation {
  mode: RebateTierMode;
  basis_amount: number;
  eligible_spend: number;
  baseline_spend: number;
  minimum_spend: number;
  cap_amount: number | null;
  tier_id: string | null;
  tier_rate: number;
  tier_order: number | null;
  breakdown: RebateTierBreakdown[];
  gross_amount: number;
  cap_applied: boolean;
  minimum_met: boolean;
  earned_amount: number;
}

@Entity('rebate_programs')
@Check(
  'CHK_rebate_program_type',
  "program_type IN ('volume','growth','loyalty','prompt_payment','mixed')",
)
@Check(
  'CHK_rebate_program_basis',
  "calculation_basis IN ('purchases','receipts','invoices','payments','manual')",
)
@Check(
  'CHK_rebate_program_tier_mode',
  "tier_mode IN ('marginal','cumulative','flat')",
)
@Check(
  'CHK_rebate_program_scope',
  "scope IN ('all','supplier','product','category')",
)
@Check(
  'CHK_rebate_program_status',
  "status IN ('draft','active','suspended','expired','terminated')",
)
@Check(
  'CHK_rebate_program_period',
  "period_type IN ('monthly','quarterly','annual')",
)
@Check('CHK_rebate_program_dates', 'end_date >= start_date')
@Index('UQ_rebate_program_code', ['organization_id', 'program_code'], {
  unique: true,
})
@Index('IDX_rebate_program_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_rebate_program_org_supplier', ['organization_id', 'supplier_id'])
export class RebateProgram {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  program_code: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', nullable: true })
  supplier_id: string | null;

  @Column({ length: 240, default: '' })
  supplier_name: string;

  @Column({ type: 'varchar', length: 30, default: 'volume' })
  program_type: RebateProgramType;

  @Column({ type: 'varchar', length: 30, default: 'purchases' })
  calculation_basis: RebateCalcBasis;

  @Column({ type: 'varchar', length: 20, default: 'cumulative' })
  tier_mode: RebateTierMode;

  @Column({ type: 'varchar', length: 20, default: 'all' })
  scope: RebateScope;

  @Column({ type: 'simple-json', default: '[]' })
  product_ids: string[];

  @Column({ type: 'simple-json', default: '[]' })
  categories: string[];

  @Column({ type: Date })
  start_date: string;

  @Column({ type: Date })
  end_date: string;

  @Column({ type: 'varchar', length: 20, default: 'quarterly' })
  period_type: RebatePeriodType;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  target_spend: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  minimum_spend: number;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  cap_amount: number | null;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  baseline_spend: number;

  @Column({ type: 'int', default: 30 })
  settlement_terms_days: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: RebateProgramStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: Date, nullable: true })
  activated_at: Date | null;

  @Column({ type: Date, nullable: true })
  terminated_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('rebate_tiers')
@Check('CHK_rebate_tier_threshold', 'threshold_from >= 0')
@Check(
  'CHK_rebate_tier_window',
  'threshold_to IS NULL OR threshold_to > threshold_from',
)
@Check(
  'CHK_rebate_tier_rate',
  'rate_percent >= 0 AND rate_percent <= 100',
)
@Index('UQ_rebate_tier_order', ['program_id', 'tier_order'], { unique: true })
@Index('IDX_rebate_tier_program', ['program_id', 'threshold_from'])
export class RebateTier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  program_id: string;

  @Column({ type: 'int' })
  tier_order: number;

  @Column('decimal', { precision: 15, scale: 2 })
  threshold_from: number;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  threshold_to: number | null;

  @Column('decimal', { precision: 7, scale: 4, default: 0 })
  rate_percent: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  flat_amount: number;

  @Column({ length: 200, default: '' })
  description: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('rebate_transactions')
@Check(
  'CHK_rebate_transaction_status',
  "status IN ('eligible','excluded','reversed')",
)
@Index('UQ_rebate_transaction_source', [
  'organization_id',
  'program_id',
  'source_type',
  'source_id',
], { unique: true })
@Index('IDX_rebate_transaction_org_program_date', [
  'organization_id',
  'program_id',
  'transaction_date',
])
@Index('IDX_rebate_transaction_org_status', ['organization_id', 'status'])
export class RebateTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  program_id: string;

  @Column({ length: 30, default: 'manual' })
  source_type: string;

  @Column({ length: 120, nullable: true })
  source_id: string | null;

  @Column({ length: 160, default: '' })
  source_reference: string;

  @Column({ type: Date })
  transaction_date: string;

  @Column('decimal', { precision: 15, scale: 2 })
  base_amount: number;

  @Column('decimal', { precision: 15, scale: 3, default: 0 })
  quantity: number;

  @Column({ type: 'varchar', nullable: true })
  product_id: string | null;

  @Column({ length: 240, default: '' })
  product_name: string;

  @Column({ type: 'varchar', nullable: true })
  supplier_id: string | null;

  @Column({ length: 160, default: '' })
  category: string;

  @Column({ type: 'varchar', length: 20, default: 'eligible' })
  status: RebateTransactionStatus;

  @Column({ type: 'text', default: '' })
  exclusion_reason: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, unknown> | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('rebate_accruals')
@Check(
  'CHK_rebate_accrual_status',
  "status IN ('draft','posted','claimed','settled','reversed')",
)
@Index('UQ_rebate_accrual_period', ['organization_id', 'program_id', 'period_key'], {
  unique: true,
})
@Index('IDX_rebate_accrual_org_status', [
  'organization_id',
  'status',
  'period_start',
])
@Index('IDX_rebate_accrual_program', ['program_id', 'period_start'])
export class RebateAccrual {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  program_id: string;

  @Column({ length: 20 })
  period_key: string;

  @Column({ type: Date })
  period_start: string;

  @Column({ type: Date })
  period_end: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  eligible_spend: number;

  @Column({ type: 'int', default: 0 })
  transaction_count: number;

  @Column({ type: 'uuid', nullable: true })
  tier_id: string | null;

  @Column('decimal', { precision: 7, scale: 4, default: 0 })
  tier_rate: number;

  @Column({ type: 'varchar', length: 20, default: 'cumulative' })
  tier_mode: RebateTierMode;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  gross_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  adjustment_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  accrued_amount: number;

  @Column({ default: false })
  cap_applied: boolean;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: RebateAccrualStatus;

  @Column({ type: 'simple-json', nullable: true })
  calculation: RebateCalculation | null;

  @Column({ type: Date, nullable: true })
  calculated_at: Date | null;

  @Column({ type: Date, nullable: true })
  posted_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  claim_id: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('rebate_claims')
@Check(
  'CHK_rebate_claim_status',
  "status IN ('draft','submitted','under_review','approved','partially_approved','rejected','settled','cancelled')",
)
@Check('CHK_rebate_claim_dates', 'period_to >= period_from')
@Index('UQ_rebate_claim_number', ['organization_id', 'claim_number'], {
  unique: true,
})
@Index('IDX_rebate_claim_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_rebate_claim_program', ['program_id', 'period_from'])
export class RebateClaim {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  claim_number: string;

  @Column({ type: 'uuid' })
  program_id: string;

  @Column({ type: Date })
  period_from: string;

  @Column({ type: Date })
  period_to: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  claimed_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  approved_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  settled_amount: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: RebateClaimStatus;

  @Column({ type: 'uuid', nullable: true })
  submitted_by: string | null;

  @Column({ type: Date, nullable: true })
  submitted_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string | null;

  @Column({ type: Date, nullable: true })
  reviewed_at: Date | null;

  @Column({ type: 'text', default: '' })
  reviewer_notes: string;

  @Column({ length: 160, default: '' })
  settlement_reference: string;

  @Column({ type: Date, nullable: true })
  settled_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('rebate_chargebacks')
@Check(
  'CHK_chargeback_status',
  "status IN ('open','investigating','approved','rejected','partially_recovered','recovered','written_off')",
)
@Check(
  'CHK_chargeback_reason',
  "reason_code IN ('short_payment','price_variance','quality_deduction','freight_deduction','promotional_deduction','duplicate_invoice','unauthorized_charge','damage','late_delivery','other')",
)
@Check(
  'CHK_chargeback_source',
  "source_type IN ('invoice','payment','receipt','manual')",
)
@Check('CHK_chargeback_amount', 'amount > 0')
@Check('CHK_chargeback_recovered', 'recovered_amount >= 0 AND recovered_amount <= amount')
@Index('UQ_chargeback_number', ['organization_id', 'chargeback_number'], {
  unique: true,
})
@Index('IDX_chargeback_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_chargeback_org_supplier', ['organization_id', 'supplier_id'])
@Index('IDX_chargeback_org_reason', ['organization_id', 'reason_code'])
export class RebateChargeback {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  chargeback_number: string;

  @Column({ type: 'varchar', nullable: true })
  supplier_id: string | null;

  @Column({ length: 240, default: '' })
  supplier_name: string;

  @Column({ type: 'varchar', length: 30, default: 'manual' })
  source_type: ChargebackSourceType;

  @Column({ length: 160, default: '' })
  source_reference: string;

  @Column({ type: 'varchar', length: 40 })
  reason_code: ChargebackReasonCode;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column('decimal', { precision: 15, scale: 2 })
  amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  recovered_amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ length: 500, default: '' })
  evidence_reference: string;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: ChargebackStatus;

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string | null;

  @Column({ type: 'text', default: '' })
  resolution_notes: string;

  @Column({ type: Date, nullable: true })
  due_date: string | null;

  @Column({ type: Date, nullable: true })
  resolved_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
