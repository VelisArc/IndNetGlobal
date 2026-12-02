import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Equity & Cap Table Management.
 *
 * Tables:
 *   equity_shareholders - shareholders of record and issued holdings
 *   equity_rounds       - priced financing rounds with dilution model
 *   equity_dividends    - declared dividends with withholding and net payout
 *   equity_events       - append-only lifecycle timeline
 */
export class EquityManagement20261220020000 implements MigrationInterface {
  name = 'EquityManagement20261220020000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS equity_shareholders (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        name VARCHAR(200) NOT NULL,
        contact_email VARCHAR(200),
        share_class VARCHAR(20) NOT NULL DEFAULT 'ordinary'
          CHECK (share_class IN ('ordinary','preference','founder','esop','convertible')),
        shares_held BIGINT NOT NULL DEFAULT 0 CHECK (shares_held >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_equity_holder_org ON equity_shareholders(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_equity_holder_status ON equity_shareholders(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS equity_rounds (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        name VARCHAR(60) NOT NULL,
        pre_money_valuation NUMERIC(18,2) NOT NULL CHECK (pre_money_valuation >= 0),
        fully_diluted_shares BIGINT NOT NULL CHECK (fully_diluted_shares > 0),
        investment NUMERIC(18,2) NOT NULL CHECK (investment >= 0),
        price_per_share NUMERIC(12,4) NOT NULL DEFAULT 0,
        new_shares BIGINT NOT NULL DEFAULT 0,
        post_money_valuation NUMERIC(18,2) NOT NULL DEFAULT 0,
        investor_ownership_pct NUMERIC(8,4) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','closed')),
        closed_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_equity_round_org ON equity_rounds(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_equity_round_status ON equity_rounds(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS equity_dividends (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        name VARCHAR(60) NOT NULL,
        total_shares BIGINT NOT NULL CHECK (total_shares > 0),
        dividend_per_share NUMERIC(12,4) NOT NULL CHECK (dividend_per_share >= 0),
        withholding_pct NUMERIC(7,4) NOT NULL DEFAULT 0,
        gross_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        withholding_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        net_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'declared' CHECK (status IN ('declared','paid')),
        paid_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_equity_div_org ON equity_dividends(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_equity_div_status ON equity_dividends(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS equity_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_equity_event_org ON equity_events(organization_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS equity_events`);
    await runner.query(`DROP TABLE IF EXISTS equity_dividends`);
    await runner.query(`DROP TABLE IF EXISTS equity_rounds`);
    await runner.query(`DROP TABLE IF EXISTS equity_shareholders`);
  }
}