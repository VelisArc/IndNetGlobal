import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Equity & Dividend Management.
 *
 * Tables:
 *   eq_shareholders           - registered shareholders
 *   eq_share_classes          - issued share classes
 *   eq_shareholdings          - per-shareholder holdings by class
 *   eq_dividend_declarations  - declared dividends with totals
 *   eq_dividend_allocations   - per-shareholder dividend allocations
 */
export class EquityDividendManagement20261221020000 implements MigrationInterface {
  name = 'EquityDividendManagement20261221020000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS eq_shareholders (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        name VARCHAR(300) NOT NULL,
        holder_type VARCHAR(20) NOT NULL DEFAULT 'individual'
          CHECK (holder_type IN ('individual','corporate','fund','trust')),
        country VARCHAR(80) NOT NULL DEFAULT 'Unknown',
        tax_id VARCHAR(60),
        email VARCHAR(200),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_eq_shareholder_org ON eq_shareholders(organization_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS eq_share_classes (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(120) NOT NULL,
        par_value NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (par_value >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        voting_rights BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_eq_share_class_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_eq_share_class_org ON eq_share_classes(organization_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS eq_shareholdings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        shareholder_id UUID NOT NULL REFERENCES eq_shareholders(id) ON DELETE CASCADE,
        share_class_id UUID NOT NULL REFERENCES eq_share_classes(id) ON DELETE CASCADE,
        shares BIGINT NOT NULL DEFAULT 0 CHECK (shares >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_eq_holding UNIQUE (organization_id, shareholder_id, share_class_id)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_eq_holding_org ON eq_shareholdings(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_eq_holding_class ON eq_shareholdings(organization_id, share_class_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS eq_dividend_declarations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        reference VARCHAR(40) NOT NULL,
        share_class_id UUID NOT NULL REFERENCES eq_share_classes(id) ON DELETE CASCADE,
        amount_per_share NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (amount_per_share >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        withholding_pct NUMERIC(6,4) NOT NULL DEFAULT 0 CHECK (withholding_pct >= 0),
        record_date DATE NOT NULL,
        payment_date DATE,
        total_gross NUMERIC(18,2) NOT NULL DEFAULT 0,
        total_withholding NUMERIC(18,2) NOT NULL DEFAULT 0,
        total_net NUMERIC(18,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'declared'
          CHECK (status IN ('declared','paid','cancelled')),
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_eq_dividend_reference UNIQUE (organization_id, reference)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_eq_dividend_org ON eq_dividend_declarations(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_eq_dividend_status ON eq_dividend_declarations(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS eq_dividend_allocations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        declaration_id UUID NOT NULL REFERENCES eq_dividend_declarations(id) ON DELETE CASCADE,
        shareholder_id UUID NOT NULL REFERENCES eq_shareholders(id) ON DELETE CASCADE,
        shares BIGINT NOT NULL DEFAULT 0 CHECK (shares >= 0),
        gross NUMERIC(18,2) NOT NULL DEFAULT 0,
        withholding NUMERIC(18,2) NOT NULL DEFAULT 0,
        net NUMERIC(18,2) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_eq_allocation_org ON eq_dividend_allocations(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_eq_allocation_declaration ON eq_dividend_allocations(organization_id, declaration_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS eq_dividend_allocations`);
    await runner.query(`DROP TABLE IF EXISTS eq_dividend_declarations`);
    await runner.query(`DROP TABLE IF EXISTS eq_shareholdings`);
    await runner.query(`DROP TABLE IF EXISTS eq_share_classes`);
    await runner.query(`DROP TABLE IF EXISTS eq_shareholders`);
  }
}