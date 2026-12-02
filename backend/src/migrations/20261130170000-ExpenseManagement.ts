import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Expense Policies, Claims & Items.
 */
export class ExpenseManagement20261130170000 implements MigrationInterface {
  name = 'ExpenseManagement20261130170000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS expense_policies (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      policy_number varchar(80) NOT NULL,
      name varchar(200) NOT NULL,
      category varchar(40) NOT NULL,
      limit_amount numeric(15,2) NOT NULL DEFAULT 0,
      limit_period varchar(20) NOT NULL DEFAULT 'per_claim',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      requires_receipt boolean NOT NULL DEFAULT true,
      auto_approve_below numeric(15,2),
      is_active boolean NOT NULL DEFAULT true,
      notes text NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_expense_policy_period" CHECK (limit_period IN ('per_claim','per_day','per_month')),
      CONSTRAINT "CHK_expense_policy_limit" CHECK (limit_amount >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_expense_policy_category" ON expense_policies (organization_id, category)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS expense_claims (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      claim_number varchar(80) NOT NULL,
      title varchar(250) NOT NULL,
      category varchar(40),
      purpose text NOT NULL DEFAULT '',
      claimant_id uuid,
      claimant_name varchar(200) NOT NULL DEFAULT '',
      created_by uuid,
      cost_center varchar(100),
      trip_start date,
      trip_end date,
      total_amount numeric(15,2) NOT NULL DEFAULT 0,
      item_count integer NOT NULL DEFAULT 0,
      status varchar(20) NOT NULL DEFAULT 'draft',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      submitted_at timestamp,
      reviewed_by uuid,
      reviewed_by_name varchar(200) NOT NULL DEFAULT '',
      reviewed_at timestamp,
      decision_notes text NOT NULL DEFAULT '',
      rejection_reason text NOT NULL DEFAULT '',
      reimbursed_at timestamp,
      reimbursement_reference varchar(120) NOT NULL DEFAULT '',
      payment_method varchar(40) NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_expense_claim_status" CHECK (status IN ('draft','submitted','under_review','approved','rejected','reimbursed','cancelled')),
      CONSTRAINT "CHK_expense_claim_total" CHECK (total_amount >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_expense_claim_number" ON expense_claims (organization_id, claim_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_expense_claims_org_status" ON expense_claims (organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_expense_claims_claimant" ON expense_claims (organization_id, claimant_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS expense_items (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      claim_id uuid NOT NULL REFERENCES expense_claims(id) ON DELETE CASCADE,
      category varchar(40) NOT NULL,
      description varchar(300) NOT NULL DEFAULT '',
      merchant varchar(200) NOT NULL DEFAULT '',
      spent_at date,
      amount numeric(15,2) NOT NULL,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      policy_limit_amount numeric(15,2),
      policy_flag varchar(20) NOT NULL DEFAULT 'within_policy',
      receipt_file_url varchar(500) NOT NULL DEFAULT '',
      receipt_file_name varchar(300) NOT NULL DEFAULT '',
      receipt_mime_type varchar(100) NOT NULL DEFAULT '',
      notes text NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_expense_item_flag" CHECK (policy_flag IN ('within_policy','over_limit','missing_receipt')),
      CONSTRAINT "CHK_expense_item_amount" CHECK (amount > 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_expense_items_claim" ON expense_items (organization_id, claim_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS expense_items');
    await runner.query('DROP TABLE IF EXISTS expense_claims');
    await runner.query('DROP TABLE IF EXISTS expense_policies');
  }
}