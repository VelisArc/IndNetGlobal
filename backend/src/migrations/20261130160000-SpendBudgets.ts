import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Spend Budgets & Snapshots.
 */
export class SpendBudgets20261130160000 implements MigrationInterface {
  name = 'SpendBudgets20261130160000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS spend_budgets (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      budget_number varchar(80) NOT NULL,
      name varchar(200) NOT NULL,
      scope_type varchar(20) NOT NULL DEFAULT 'total',
      scope_value varchar(200) NOT NULL DEFAULT '',
      period_type varchar(20) NOT NULL DEFAULT 'monthly',
      period_start date NOT NULL,
      period_end date NOT NULL,
      limit_amount numeric(15,2) NOT NULL,
      alert_threshold_pct numeric(5,2) NOT NULL DEFAULT 80,
      enforcement varchar(10) NOT NULL DEFAULT 'soft',
      status varchar(20) NOT NULL DEFAULT 'active',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      owner_id uuid,
      owner_name varchar(200) NOT NULL DEFAULT '',
      notes text NOT NULL DEFAULT '',
      last_alert_at timestamp,
      created_by uuid,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_spend_budget_scope" CHECK (scope_type IN ('category','department','supplier','project','total')),
      CONSTRAINT "CHK_spend_budget_period_type" CHECK (period_type IN ('monthly','quarterly','half_yearly','yearly','custom')),
      CONSTRAINT "CHK_spend_budget_status" CHECK (status IN ('draft','active','closed')),
      CONSTRAINT "CHK_spend_budget_enforcement" CHECK (enforcement IN ('soft','hard')),
      CONSTRAINT "CHK_spend_budget_limit" CHECK (limit_amount > 0),
      CONSTRAINT "CHK_spend_budget_threshold" CHECK (alert_threshold_pct > 0 AND alert_threshold_pct <= 100)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_spend_budget_number" ON spend_budgets (organization_id, budget_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_spend_budgets_org_period" ON spend_budgets (organization_id, period_start, period_end, status)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS budget_snapshots (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      budget_id uuid NOT NULL REFERENCES spend_budgets(id) ON DELETE CASCADE,
      period_key varchar(20) NOT NULL,
      period_start date NOT NULL,
      period_end date NOT NULL,
      budget_amount numeric(15,2) NOT NULL DEFAULT 0,
      committed_amount numeric(15,2) NOT NULL DEFAULT 0,
      invoiced_amount numeric(15,2) NOT NULL DEFAULT 0,
      paid_amount numeric(15,2) NOT NULL DEFAULT 0,
      utilization_pct numeric(8,2) NOT NULL DEFAULT 0,
      remaining_amount numeric(15,2) NOT NULL DEFAULT 0,
      projected_amount numeric(15,2) NOT NULL DEFAULT 0,
      status varchar(20) NOT NULL DEFAULT 'on_track',
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "UQ_budget_snapshot_period" UNIQUE (organization_id, budget_id, period_key)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_budget_snapshots_budget" ON budget_snapshots (organization_id, budget_id, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS budget_snapshots');
    await runner.query('DROP TABLE IF EXISTS spend_budgets');
  }
}