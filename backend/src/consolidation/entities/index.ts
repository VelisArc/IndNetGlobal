import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ConsolidationMethod = 'full' | 'proportionate' | 'equity';
export type EntityLifecycle = 'active' | 'inactive';
export type TrialBalanceStatus = 'draft' | 'submitted' | 'approved' | 'locked';
export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
export type IntercompanyDocType =
  | 'invoice'
  | 'loan'
  | 'service'
  | 'royalty'
  | 'dividend'
  | 'other';
export type IntercompanyStatus = 'open' | 'matched' | 'disputed' | 'eliminated';
export type RateType = 'closing' | 'average' | 'historical';
export type RunStatus = 'calculated' | 'posted' | 'locked';
export type EliminationKind =
  | 'intercompany_balance'
  | 'intercompany_pl'
  | 'investment'
  | 'dividend'
  | 'unrealized_profit'
  | 'manual';

/**
 * A legal entity inside the reporting group. `ownershipPct` is the direct
 * stake held by `parentId`; effective ownership is derived through the whole
 * chain by the consolidation engine rather than trusted from the client.
 */
@Entity('cons_entities')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'parentId'])
export class ConsolidationEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ length: 80, nullable: true })
  country?: string | null;

  @Column({ name: 'functional_currency', length: 10, default: 'INR' })
  functionalCurrency!: string;

  @Column({ name: 'parent_id', type: 'uuid', nullable: true })
  parentId?: string | null;

  @Column({
    name: 'ownership_pct',
    type: 'decimal',
    precision: 7,
    scale: 4,
    default: 100,
  })
  ownershipPct!: number;

  @Column({ type: 'varchar', name: 'consolidation_method', length: 20, default: 'full' })
  consolidationMethod!: ConsolidationMethod;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: EntityLifecycle;

  @Column({ name: 'fiscal_year_end', length: 5, default: '03-31' })
  fiscalYearEnd!: string;

  @Column({ name: 'is_holding', default: false })
  isHolding!: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** One reporting-period trial balance per entity. */
@Entity('cons_trial_balances')
@Index(['organizationId'])
@Index(['organizationId', 'entityId', 'period'], { unique: true })
@Index(['organizationId', 'status'])
export class ConsolidationTrialBalance {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'entity_id', type: 'uuid' })
  entityId!: string;

  @Column({ length: 7 })
  period!: string;

  @Column({ length: 10 })
  currency!: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: TrialBalanceStatus;

  @Column({ name: 'total_debit', type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalDebit!: number;

  @Column({ name: 'total_credit', type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalCredit!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  difference!: number;

  @Column({ name: 'line_count', type: 'int', default: 0 })
  lineCount!: number;

  @Column({ name: 'submitted_at', type: Date, nullable: true })
  submittedAt?: Date | null;

  @Column({ name: 'submitted_by', length: 100, nullable: true })
  submittedBy?: string | null;

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdBy?: string | null;

  @Column({ name: 'approved_at', type: Date, nullable: true })
  approvedAt?: Date | null;

  @Column({ name: 'approved_by', length: 100, nullable: true })
  approvedBy?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Account-level debit/credit lines for a trial balance. */
@Entity('cons_trial_balance_lines')
@Index(['organizationId'])
@Index(['organizationId', 'trialBalanceId'])
export class ConsolidationTrialBalanceLine {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'trial_balance_id', type: 'uuid' })
  trialBalanceId!: string;

  @Column({ name: 'account_code', length: 40 })
  accountCode!: string;

  @Column({ name: 'account_name', length: 200 })
  accountName!: string;

  @Column({ type: 'varchar', name: 'account_type', length: 20 })
  accountType!: AccountType;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  debit!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  credit!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/**
 * One side of an intercompany balance or transaction. Consolidation matches
 * opposite sides by period, counterparty, currency and amount tolerance.
 */
@Entity('cons_intercompany_transactions')
@Index(['organizationId'])
@Index(['organizationId', 'period'])
@Index(['organizationId', 'fromEntityId'])
@Index(['organizationId', 'toEntityId'])
@Index(['organizationId', 'status'])
export class ConsolidationIntercompanyTransaction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 7 })
  period!: string;

  @Column({ name: 'from_entity_id', type: 'uuid' })
  fromEntityId!: string;

  @Column({ name: 'to_entity_id', type: 'uuid' })
  toEntityId!: string;

  @Column({ type: 'varchar', name: 'doc_type', length: 20, default: 'invoice' })
  docType!: IntercompanyDocType;

  @Column({ length: 100 })
  reference!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount!: number;

  @Column({ length: 10 })
  currency!: string;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status!: IntercompanyStatus;

  @Column({ name: 'matched_transaction_id', type: 'uuid', nullable: true })
  matchedTransactionId?: string | null;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Period exchange rates used for closing, average and historical translation. */
@Entity('cons_fx_rates')
@Index(['organizationId'])
@Index(
  ['organizationId', 'period', 'fromCurrency', 'toCurrency', 'rateType'],
  { unique: true },
)
export class ConsolidationFxRate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 7 })
  period!: string;

  @Column({ name: 'from_currency', length: 10 })
  fromCurrency!: string;

  @Column({ name: 'to_currency', length: 10 })
  toCurrency!: string;

  @Column({ type: 'varchar', name: 'rate_type', length: 20 })
  rateType!: RateType;

  @Column({ type: 'decimal', precision: 18, scale: 8 })
  rate!: number;

  @Column({ length: 120, nullable: true })
  source?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** Immutable calculation snapshot for one period and reporting currency. */
@Entity('cons_runs')
@Index(['organizationId'])
@Index(['organizationId', 'period', 'baseCurrency'], { unique: true })
@Index(['organizationId', 'status'])
export class ConsolidationRun {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 7 })
  period!: string;

  @Column({ name: 'base_currency', length: 10 })
  baseCurrency!: string;

  @Column({ type: 'varchar', length: 20, default: 'calculated' })
  status!: RunStatus;

  @Column({ name: 'entity_count', type: 'int', default: 0 })
  entityCount!: number;

  @Column({ name: 'elimination_count', type: 'int', default: 0 })
  eliminationCount!: number;

  @Column({ name: 'total_assets', type: 'decimal', precision: 20, scale: 2, default: 0 })
  totalAssets!: number;

  @Column({ name: 'total_liabilities', type: 'decimal', precision: 20, scale: 2, default: 0 })
  totalLiabilities!: number;

  @Column({ name: 'total_equity', type: 'decimal', precision: 20, scale: 2, default: 0 })
  totalEquity!: number;

  @Column({ name: 'total_revenue', type: 'decimal', precision: 20, scale: 2, default: 0 })
  totalRevenue!: number;

  @Column({ name: 'total_expenses', type: 'decimal', precision: 20, scale: 2, default: 0 })
  totalExpenses!: number;

  @Column({ name: 'net_income', type: 'decimal', precision: 20, scale: 2, default: 0 })
  netIncome!: number;

  @Column({
    name: 'minority_interest',
    type: 'decimal',
    precision: 20,
    scale: 2,
    default: 0,
  })
  minorityInterest!: number;

  @Column({
    name: 'translation_reserve',
    type: 'decimal',
    precision: 20,
    scale: 2,
    default: 0,
  })
  translationReserve!: number;

  @Column({ name: 'balance_check', type: 'decimal', precision: 20, scale: 2, default: 0 })
  balanceCheck!: number;

  @Column({ type: 'simple-json', default: () => "'[]'" })
  warnings!: string[];

  @Column({ type: 'simple-json', default: () => "'{}'" })
  statement!: Record<string, unknown>;

  @Column({ name: 'calculated_at', type: Date, default: () => 'CURRENT_TIMESTAMP' })
  calculatedAt!: Date;

  @Column({ name: 'calculated_by', length: 100, nullable: true })
  calculatedBy?: string | null;

  @Column({ name: 'posted_at', type: Date, nullable: true })
  postedAt?: Date | null;

  @Column({ name: 'posted_by', length: 100, nullable: true })
  postedBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Elimination entries produced by a run, or entered manually. */
@Entity('cons_eliminations')
@Index(['organizationId'])
@Index(['organizationId', 'runId'])
export class ConsolidationElimination {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'run_id', type: 'uuid' })
  runId!: string;

  @Column({ type: 'varchar', length: 30 })
  kind!: EliminationKind;

  @Column({ name: 'from_entity_id', type: 'uuid', nullable: true })
  fromEntityId?: string | null;

  @Column({ name: 'to_entity_id', type: 'uuid', nullable: true })
  toEntityId?: string | null;

  @Column({ name: 'account_code', length: 40, nullable: true })
  accountCode?: string | null;

  @Column({ name: 'account_name', length: 200, nullable: true })
  accountName?: string | null;

  @Column({ type: 'varchar', name: 'account_type', length: 20, nullable: true })
  accountType?: AccountType | null;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  amount!: number;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'auto_generated', default: true })
  autoGenerated!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
