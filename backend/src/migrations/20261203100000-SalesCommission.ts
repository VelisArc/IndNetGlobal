import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sales compensation: plans, graduated commission tiers, per-seller quotas,
 * period statements with claw-backs, adjustments and payouts.
 */
export class SalesCommission20261203100000 implements MigrationInterface {
  name = 'SalesCommission20261203100000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS commission_plans (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(200) NOT NULL,
      description text NOT NULL DEFAULT '',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      basis varchar(20) NOT NULL DEFAULT 'gross_revenue',
      quota_period varchar(20) NOT NULL DEFAULT 'monthly',
      quota_amount numeric(15,2) NOT NULL DEFAULT 0,
      is_active boolean NOT NULL DEFAULT true,
      is_default boolean NOT NULL DEFAULT false,
      effective_from date,
      effective_to date,
      clawback_window_days integer NOT NULL DEFAULT 90,
      created_by varchar(64),
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_commission_plan_basis" CHECK (basis IN ('gross_revenue','weighted_revenue','pipeline_value')),
      CONSTRAINT "CHK_commission_plan_quota_period" CHECK (quota_period IN ('monthly','quarterly','half_yearly','yearly')),
      CONSTRAINT "CHK_commission_plan_quota" CHECK (quota_amount >= 0),
      CONSTRAINT "CHK_commission_plan_window" CHECK (clawback_window_days >= 0 AND clawback_window_days <= 730)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_commission_plan_org_name" ON commission_plans (organization_id, name)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_commission_plan_org" ON commission_plans (organization_id, is_active)`,
    );
    // At most one default plan per organization.
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_commission_plan_default" ON commission_plans (organization_id) WHERE is_default = true`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS commission_tiers (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      plan_id varchar(64) NOT NULL,
      lower_bound numeric(8,2) NOT NULL DEFAULT 0,
      upper_bound numeric(8,2),
      label varchar(120) NOT NULL DEFAULT '',
      rate_percent numeric(6,2) NOT NULL DEFAULT 0,
      accelerator_percent numeric(6,2) NOT NULL DEFAULT 0,
      sort_order integer NOT NULL DEFAULT 0,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_commission_tier_rate" CHECK (rate_percent >= 0 AND rate_percent <= 100),
      CONSTRAINT "CHK_commission_tier_accelerator" CHECK (accelerator_percent >= 0 AND accelerator_percent <= 500),
      CONSTRAINT "CHK_commission_tier_bounds" CHECK (lower_bound >= 0 AND (upper_bound IS NULL OR upper_bound > lower_bound)),
      CONSTRAINT "CHK_commission_tier_order" CHECK (sort_order >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_commission_tier_plan_bound" ON commission_tiers (plan_id, lower_bound)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_commission_tier_plan" ON commission_tiers (plan_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_commission_tier_org" ON commission_tiers (organization_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS commission_quotas (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      period varchar(32) NOT NULL,
      user_id varchar(64) NOT NULL,
      user_name varchar(200) NOT NULL DEFAULT '',
      plan_id varchar(64),
      quota_amount numeric(15,2) NOT NULL DEFAULT 0,
      notes text NOT NULL DEFAULT '',
      created_by varchar(64),
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_commission_quota_amount" CHECK (quota_amount >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_commission_quota_user_period" ON commission_quotas (organization_id, user_id, period)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_commission_quota_org_period" ON commission_quotas (organization_id, period)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS commission_statements (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      period varchar(32) NOT NULL,
      user_id varchar(64) NOT NULL,
      user_name varchar(200) NOT NULL DEFAULT '',
      plan_id varchar(64) NOT NULL,
      plan_name varchar(200) NOT NULL DEFAULT '',
      qualifying_amount numeric(15,2) NOT NULL DEFAULT 0,
      gross_amount numeric(15,2) NOT NULL DEFAULT 0,
      adjustment_amount numeric(15,2) NOT NULL DEFAULT 0,
      clawback_amount numeric(15,2) NOT NULL DEFAULT 0,
      net_amount numeric(15,2) NOT NULL DEFAULT 0,
      payout_amount numeric(15,2) NOT NULL DEFAULT 0,
      attainment_percent numeric(8,2) NOT NULL DEFAULT 0,
      quota_amount numeric(15,2) NOT NULL DEFAULT 0,
      lines jsonb,
      tier_breakdown jsonb,
      status varchar(20) NOT NULL DEFAULT 'draft',
      notes text NOT NULL DEFAULT '',
      approved_by varchar(64),
      approved_at timestamp,
      created_by varchar(64),
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_commission_statement_status" CHECK (status IN ('draft','approved','paid','cancelled')),
      CONSTRAINT "CHK_commission_statement_amounts" CHECK (gross_amount >= 0 AND net_amount >= 0 AND payout_amount >= 0),
      CONSTRAINT "CHK_commission_statement_attainment" CHECK (attainment_percent >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_commission_statement_period_user" ON commission_statements (organization_id, period, user_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_commission_statement_org_status" ON commission_statements (organization_id, status, period)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS commission_adjustments (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      period varchar(32) NOT NULL,
      user_id varchar(64) NOT NULL,
      plan_id varchar(64),
      kind varchar(20) NOT NULL DEFAULT 'credit',
      amount numeric(15,2) NOT NULL DEFAULT 0,
      title varchar(200) NOT NULL,
      reason text NOT NULL DEFAULT '',
      created_by varchar(64),
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_commission_adjustment_kind" CHECK (kind IN ('credit','debit')),
      CONSTRAINT "CHK_commission_adjustment_amount" CHECK (amount >= 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_commission_adjustment_org_user" ON commission_adjustments (organization_id, user_id, period)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS commission_payouts (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      statement_id varchar(64) NOT NULL,
      user_id varchar(64) NOT NULL,
      period varchar(32) NOT NULL,
      method varchar(20) NOT NULL DEFAULT 'bank_transfer',
      amount numeric(15,2) NOT NULL DEFAULT 0,
      reference varchar(120) NOT NULL DEFAULT '',
      notes text NOT NULL DEFAULT '',
      paid_by varchar(64),
      paid_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_commission_payout_method" CHECK (method IN ('bank_transfer','payroll','cheque','upi','other')),
      CONSTRAINT "CHK_commission_payout_amount" CHECK (amount > 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_commission_payout_org_paid" ON commission_payouts (organization_id, paid_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_commission_payout_statement" ON commission_payouts (statement_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS commission_clawbacks (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      statement_id varchar(64),
      user_id varchar(64) NOT NULL,
      period varchar(32) NOT NULL,
      amount numeric(15,2) NOT NULL DEFAULT 0,
      reason varchar(200) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'open',
      resolved_by varchar(64),
      resolved_at timestamp,
      created_by varchar(64),
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_commission_clawback_status" CHECK (status IN ('open','recovered','waived','written_off')),
      CONSTRAINT "CHK_commission_clawback_amount" CHECK (amount > 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_commission_clawback_org_user" ON commission_clawbacks (organization_id, user_id, period)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_commission_clawback_org" ON commission_clawbacks (organization_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS commission_clawbacks`);
    await runner.query(`DROP TABLE IF EXISTS commission_payouts`);
    await runner.query(`DROP TABLE IF EXISTS commission_adjustments`);
    await runner.query(`DROP TABLE IF EXISTS commission_statements`);
    await runner.query(`DROP TABLE IF EXISTS commission_quotas`);
    await runner.query(`DROP TABLE IF EXISTS commission_tiers`);
    await runner.query(`DROP TABLE IF EXISTS commission_plans`);
  }
}