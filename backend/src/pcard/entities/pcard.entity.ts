import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export type PcardProgramStatus = 'active' | 'suspended' | 'closed';
export type PcardCardStatus = 'active' | 'frozen' | 'closed';
export type PcardRuleType =
  | 'mcc_blocklist'
  | 'mcc_allowlist'
  | 'merchant_blocklist'
  | 'per_txn_cap'
  | 'monthly_cap'
  | 'velocity'
  | 'split_txn'
  | 'category_cap';
export type PcardRuleSeverity = 'warning' | 'block';
export type PcardTxnStatus = 'pending' | 'posted' | 'void' | 'disputed';
export type PcardViolationStatus =
  | 'open'
  | 'acknowledged'
  | 'waived'
  | 'resolved';
export type PcardStatementStatus = 'open' | 'closed' | 'reconciled';

/**
 * P-Card program: a corporate card program (e.g. "Visa Corporate - FY26")
 * owned by one organization. Cards and policy rules hang off a program.
 */
@Entity('pcard_programs')
@Index(['organization_id', 'status'])
export class PcardProgram {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 30, default: 'visa' })
  card_network: 'visa' | 'mastercard' | 'amex' | 'rupay' | 'other';

  @Column({ type: 'varchar', length: 8, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: PcardProgramStatus;

  /** Day of month on which the statement cycle closes (1-28). */
  @Column({ type: 'int', default: 1 })
  statement_cycle_day: number;

  @Column({ type: 'simple-json', default: '{}' })
  settings: Record<string, unknown>;

  @Column({ type: 'varchar', length: 36, nullable: true })
  created_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

/**
 * A single corporate card issued under a program. Only the masked PAN is
 * ever stored — full numbers must never reach this table.
 */
@Entity('pcard_cards')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'holder_user_id'])
export class PcardCard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 36 })
  program_id: string;

  @ManyToOne(() => PcardProgram)
  @JoinColumn({ name: 'program_id' })
  program: PcardProgram;

  @Column({ type: 'varchar', length: 36, nullable: true })
  holder_user_id: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'holder_user_id' })
  holder: User | null;

  @Column({ type: 'varchar', length: 200 })
  cardholder_name: string;

  /** Masked PAN only, e.g. "411111******1234". */
  @Column({ type: 'varchar', length: 32 })
  card_number_masked: string;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: PcardCardStatus;

  @Column({
    type: 'decimal',
    precision: 18,
    scale: 2,
    nullable: true,
  })
  monthly_limit: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  daily_limit: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  per_txn_limit: number | null;

  @Column({ type: 'varchar', length: 8, default: 'INR' })
  currency: string;

  @Column({ type: 'int', nullable: true })
  expiry_month: number | null;

  @Column({ type: 'int', nullable: true })
  expiry_year: number | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  created_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

/**
 * Spend policy rule evaluated against every incoming transaction.
 * `config` shape depends on rule_type:
 *  - mcc_blocklist / mcc_allowlist: { mccs: string[] }
 *  - merchant_blocklist:           { merchants: string[] } (case-insensitive substring)
 *  - per_txn_cap:                  { amount: number }
 *  - monthly_cap:                  { amount: number }
 *  - velocity:                     { count: number, window_minutes: number }
 *  - split_txn:                    { window_minutes: number, combined_amount: number, merchant?: string }
 *  - category_cap:                 { categories: Record<string, number> } (per-category monthly caps)
 */
@Entity('pcard_policy_rules')
@Index(['organization_id', 'is_active'])
export class PcardPolicyRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  /** Null = applies to every program in the org. */
  @Column({ type: 'varchar', length: 36, nullable: true })
  program_id: string | null;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 30 })
  rule_type: PcardRuleType;

  @Column({ type: 'simple-json', default: '{}' })
  config: Record<string, any>;

  @Column({ type: 'varchar', length: 10, default: 'block' })
  severity: PcardRuleSeverity;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'varchar', length: 36, nullable: true })
  created_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

/**
 * A single card transaction as imported from the card network feed.
 * `amount_base` is the amount normalised into the card currency.
 */
@Entity('pcard_transactions')
@Index(['organization_id', 'card_id', 'txn_at'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'merchant_mcc'])
export class PcardTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 36 })
  card_id: string;

  @ManyToOne(() => PcardCard)
  @JoinColumn({ name: 'card_id' })
  card: PcardCard;

  @Column({ type: 'varchar', length: 36 })
  program_id: string;

  @Column({ type: 'varchar', length: 250 })
  merchant_name: string;

  @Column({ type: 'varchar', length: 8, nullable: true })
  merchant_mcc: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount: number;

  @Column({ type: 'varchar', length: 8, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 1 })
  fx_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount_base: number;

  @Column({ type: Date })
  txn_at: Date;

  @Column({ type: Date, nullable: true })
  posted_at: Date | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: PcardTxnStatus;

  /** Set when the transaction is matched to a PO / invoice (3-way match). */
  @Column({ type: 'varchar', length: 36, nullable: true })
  purchase_order_id: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  invoice_id: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  receipt_url: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'varchar', length: 36, nullable: true })
  created_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

/**
 * A policy violation raised while evaluating a transaction against rules.
 */
@Entity('pcard_violations')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'transaction_id'])
export class PcardViolation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 36, nullable: true })
  transaction_id: string | null;

  @Column({ type: 'varchar', length: 36 })
  rule_id: string;

  @Column({ type: 'varchar', length: 30 })
  rule_type: PcardRuleType;

  @Column({ type: 'varchar', length: 10 })
  severity: PcardRuleSeverity;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: PcardViolationStatus;

  @Column({ type: 'varchar', length: 36, nullable: true })
  resolved_by: string | null;

  @Column({ type: Date, nullable: true })
  resolved_at: Date | null;

  @Column({ type: 'text', nullable: true })
  resolution_notes: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

/**
 * Monthly statement for one card: opening balance + spend - credits +
 * payments = closing balance.
 */
@Entity('pcard_statements')
@Index(['organization_id', 'card_id', 'period_start'])
@Index(['organization_id', 'status'])
export class PcardStatement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 36 })
  card_id: string;

  @ManyToOne(() => PcardCard)
  @JoinColumn({ name: 'card_id' })
  card: PcardCard;

  @Column({ type: Date })
  period_start: string;

  @Column({ type: Date })
  period_end: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  opening_balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  spend: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  credits: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  payments: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  closing_balance: number;

  @Column({ type: 'int', default: 0 })
  txn_count: number;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: PcardStatementStatus;

  @Column({ type: Date, nullable: true })
  generated_at: Date | null;

  @Column({ type: Date, nullable: true })
  closed_at: Date | null;

  @Column({ type: Date, nullable: true })
  reconciled_at: Date | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

/**
 * Reconciliation result for a statement: how much card spend was matched to
 * POs/invoices vs left as maverick spend.
 */
@Entity('pcard_reconciliations')
@Index(['organization_id', 'statement_id'])
export class PcardReconciliation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 36 })
  statement_id: string;

  @ManyToOne(() => PcardStatement)
  @JoinColumn({ name: 'statement_id' })
  statement: PcardStatement;

  @Column({ type: 'int', default: 0 })
  matched_count: number;

  @Column({ type: 'int', default: 0 })
  unmatched_count: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  matched_amount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  match_rate: number;

  @Column({ type: 'varchar', length: 36, nullable: true })
  reconciled_by: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: Date })
  reconciled_at: Date;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}
