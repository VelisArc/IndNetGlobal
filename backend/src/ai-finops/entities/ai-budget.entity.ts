import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const AI_BUDGET_PERIOD = ['daily', 'weekly', 'monthly'] as const;
export type AiBudgetPeriod = (typeof AI_BUDGET_PERIOD)[number];

export const AI_BUDGET_SCOPE = ['organization', 'team', 'project', 'model'] as const;
export type AiBudgetScope = (typeof AI_BUDGET_SCOPE)[number];

export const AI_BUDGET_STATUS = ['active', 'paused', 'breached', 'archived'] as const;
export type AiBudgetStatus = (typeof AI_BUDGET_STATUS)[number];

/**
 * A spend ceiling for one scope over one period. `current_spend_usd` is a cached
 * rollup maintained by `evaluateBudgets`; the raw usage rows remain authoritative.
 */
@Entity('ai_budgets')
@Index('IDX_ai_budget_org_status', ['organization_id', 'status'])
@Index('IDX_ai_budget_org_scope', ['organization_id', 'scope_type', 'scope_value'])
export class AiBudget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 16, default: 'organization' })
  scope_type: AiBudgetScope;

  /** team name / project id / model id, or 'all' for organization scope. */
  @Column({ length: 120, default: 'all' })
  scope_value: string;

  @Column({ length: 10, default: 'monthly' })
  period: AiBudgetPeriod;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  limit_usd: number;

  /** Percentage of the limit at which a warning alert fires. */
  @Column({ type: 'int', default: 80 })
  alert_threshold_pct: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  current_spend_usd: number;

  @Column({ length: 20, default: 'active' })
  status: AiBudgetStatus;

  @Column({ type: Date, nullable: true })
  period_started_at: Date;

  @Column({ length: 200, nullable: true })
  description: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}