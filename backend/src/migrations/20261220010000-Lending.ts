import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lending & Loan Servicing.
 *
 * Tables:
 *   loan_products      - product rate, tenure and fee envelope
 *   loan_applications  - borrower applications moving through underwriting
 *   loan_accounts      - disbursed accounts with live outstanding balance
 *   loan_schedules     - repayment instalment rows
 *   loan_events        - append-only servicing timeline
 */
export class Lending20261220010000 implements MigrationInterface {
  name = 'Lending20261220010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS loan_products (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(160) NOT NULL,
        min_principal NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (min_principal >= 0),
        max_principal NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (max_principal >= 0),
        annual_rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (annual_rate_pct >= 0),
        min_tenure_months INTEGER NOT NULL DEFAULT 12 CHECK (min_tenure_months >= 1),
        max_tenure_months INTEGER NOT NULL DEFAULT 60 CHECK (max_tenure_months >= 1),
        processing_fee_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (processing_fee_pct >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','inactive')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_loan_product_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_loan_product_org ON loan_products(organization_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS loan_applications (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        product_id UUID NOT NULL REFERENCES loan_products(id) ON DELETE RESTRICT,
        borrower_name VARCHAR(200) NOT NULL,
        principal NUMERIC(16,2) NOT NULL CHECK (principal > 0),
        tenure_months INTEGER NOT NULL DEFAULT 12 CHECK (tenure_months >= 1),
        annual_rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (annual_rate_pct >= 0),
        purpose VARCHAR(120),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','submitted','approved','rejected','disbursed')),
        emi NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (emi >= 0),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_loan_application_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_loan_application_org ON loan_applications(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_loan_application_status ON loan_applications(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS loan_accounts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        application_id UUID,
        borrower_name VARCHAR(200) NOT NULL,
        principal NUMERIC(16,2) NOT NULL CHECK (principal > 0),
        annual_rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (annual_rate_pct >= 0),
        tenure_months INTEGER NOT NULL DEFAULT 12 CHECK (tenure_months >= 1),
        emi NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (emi >= 0),
        outstanding_principal NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (outstanding_principal >= 0),
        disbursed_date DATE NOT NULL,
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','closed','defaulted','written_off')),
        closed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_loan_account_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_loan_account_org ON loan_accounts(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_loan_account_status ON loan_accounts(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS loan_schedules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        account_id UUID NOT NULL REFERENCES loan_accounts(id) ON DELETE CASCADE,
        period INTEGER NOT NULL CHECK (period >= 1),
        due_date DATE NOT NULL,
        opening_balance NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (opening_balance >= 0),
        emi NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (emi >= 0),
        interest NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (interest >= 0),
        principal NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (principal >= 0),
        closing_balance NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (closing_balance >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
          CHECK (status IN ('scheduled','paid','partial','missed')),
        paid_amount NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_loan_schedule_period UNIQUE (organization_id, account_id, period)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_loan_schedule_org ON loan_schedules(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_loan_schedule_status ON loan_schedules(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS loan_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        account_id UUID,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_loan_event_org ON loan_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_loan_event_account ON loan_events(organization_id, account_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS loan_events`);
    await runner.query(`DROP TABLE IF EXISTS loan_schedules`);
    await runner.query(`DROP TABLE IF EXISTS loan_accounts`);
    await runner.query(`DROP TABLE IF EXISTS loan_applications`);
    await runner.query(`DROP TABLE IF EXISTS loan_products`);
  }
}