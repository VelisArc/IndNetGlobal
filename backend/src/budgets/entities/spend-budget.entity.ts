import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const BUDGET_SCOPES = [
  'category',
  'department',
  'supplier',
  'project',
  'total',
] as const;
export type BudgetScope = (typeof BUDGET_SCOPES)[number];

export const BUDGET_PERIOD_TYPES = [
  'monthly',
  'quarterly',
  'half_yearly',
  'yearly',
  'custom',
] as const;
export type BudgetPeriodType = (typeof BUDGET_PERIOD_TYPES)[number];

export const BUDGET_STATUSES = ['draft', 'active', 'closed'] as const;
export type BudgetStatus = (typeof BUDGET_STATUSES)[number];

export const BUDGET_ENFORCEMENTS = ['soft', 'hard'] as const;
export type BudgetEnforcement = (typeof BUDGET_ENFORCEMENTS)[number];

/**
 * A spend ceiling for a slice of procurement over a period;
 *
 * Utilization is computed from live commitments (open purchase orders) and
 * actuals (invoices raised inside the period), never from a cached total, so
 * the dashboard cannot drift away from the ledger it governs;
 */
@Entity('spend_budgets')
@Check(
  'CHK_spend_budget_scope',
  `scope_type IN (${BUDGET_SCOPES.map((s) => `'${s}'`).join(',')})`,
)
@Check(
  'CHK_spend_budget_period_type',
  `period_type IN (${BUDGET_PERIOD_TYPES.map((p) => `'${p}'`).join(',')})`,
)
@Check(
  'CHK_spend_budget_status',
  `status IN (${BUDGET_STATUSES.map((s) => `'${s}'`).join(',')})`,
)
@Check(
  'CHK_spend_budget_enforcement',
  `enforcement IN (${BUDGET_ENFORCEMENTS.map((e) => `'${e}'`).join(',')})`,
)
@Check('CHK_spend_budget_limit', 'limit_amount > 0')
@Check('CHK_spend_budget_threshold', 'alert_threshold_pct > 0 AND alert_threshold_pct <= 100')
@Index('UQ_spend_budget_number', ['organization_id', 'budget_number'], {
  unique: true,
})
@Index('IDX_spend_budgets_org_period', [
  'organization_id',
  'period_start',
  'period_end',
  'status',
])
export class SpendBudget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  budget_number: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'total' })
  scope_type: BudgetScope | string;

  @Column({ length: 200, default: '' })
  scope_value: string;

  @Column({ type: 'varchar', length: 20, default: 'monthly' })
  period_type: BudgetPeriodType | string;

  @Column({ type: Date })
  period_start: string;

  @Column({ type: Date })
  period_end: string;

  @Column('decimal', { precision: 15, scale: 2 })
  limit_amount: number;

  @Column('decimal', { precision: 5, scale: 2, default: 80 })
  alert_threshold_pct: number;

  @Column({ type: 'varchar', length: 10, default: 'soft' })
  enforcement: BudgetEnforcement | string;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: BudgetStatus | string;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('uuid', { nullable: true })
  owner_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ nullable: true })
  last_alert_at: Date | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('budget_snapshots')
@Index('UQ_budget_snapshot_period', ['organization_id', 'budget_id', 'period_key'], {
  unique: true,
})
@Index('IDX_budget_snapshots_budget', ['organization_id', 'budget_id', 'created_at'])
export class BudgetSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  budget_id: string;

  @Column({ length: 20 })
  period_key: string;

  @Column({ type: Date })
  period_start: string;

  @Column({ type: Date })
  period_end: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  budget_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  committed_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  invoiced_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  paid_amount: number;

  @Column('decimal', { precision: 8, scale: 2, default: 0 })
  utilization_pct: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  remaining_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  projected_amount: number;

  @Column({ length: 20, default: 'on_track' })
  status: string;

  @CreateDateColumn()
  created_at: Date;
}
