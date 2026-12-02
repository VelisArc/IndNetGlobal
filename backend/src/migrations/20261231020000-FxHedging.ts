import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * FX Hedging & Exposure Management.
 *
 * Tables:
 *   fx_exposures                    - underlying foreign-currency exposures
 *   fx_hedges                       - hedge instruments (forward, option, swap)
 *   fx_hedge_relationships          - exposure-to-hedge links with hedge ratio
 *   fx_hedge_effectiveness_tests    - periodic IAS 39 / IFRS 9 effectiveness tests
 *   fx_mark_to_market               - mark-to-market valuations per hedge
 */
export class FxHedging20261231020000 implements MigrationInterface {
  name = 'FxHedging20261231020000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fx_exposures (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(60) NOT NULL,
        description VARCHAR(200) NOT NULL,
        exposure_type VARCHAR(30) NOT NULL
          CHECK (exposure_type IN ('receivable','payable','forecast_transaction','foreign_currency_loan','net_investment')),
        currency VARCHAR(10) NOT NULL,
        amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
        functional_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        transaction_date TIMESTAMPTZ NOT NULL,
        due_date TIMESTAMPTZ NOT NULL,
        base_currency VARCHAR(10) NOT NULL,
        spot_rate NUMERIC(10,6) NOT NULL,
        hedged_percent NUMERIC(5,2) NOT NULL DEFAULT 0
          CHECK (hedged_percent >= 0 AND hedged_percent <= 100),
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','partially_hedged','fully_hedged','matured','closed')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_fx_exposure_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_exposure_org ON fx_exposures(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_exposure_status ON fx_exposures(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_exposure_currency ON fx_exposures(organization_id, currency)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_exposure_due ON fx_exposures(organization_id, due_date)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fx_hedges (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(60) NOT NULL,
        hedge_type VARCHAR(20) NOT NULL
          CHECK (hedge_type IN ('cash_flow','fair_value','net_investment')),
        instrument_type VARCHAR(30) NOT NULL
          CHECK (instrument_type IN ('forward','option','swap','futures','money_market')),
        currency_pair VARCHAR(15) NOT NULL,
        notional NUMERIC(18,2) NOT NULL CHECK (notional > 0),
        contract_rate NUMERIC(10,6) NOT NULL,
        spot_rate_at_initiation NUMERIC(10,6) NOT NULL,
        trade_date TIMESTAMPTZ NOT NULL,
        maturity_date TIMESTAMPTZ NOT NULL,
        forward_points NUMERIC(10,6),
        premium_paid NUMERIC(18,2) NOT NULL DEFAULT 0,
        premium_received NUMERIC(18,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','settled','matured','cancelled')),
        counterparty TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_fx_hedge_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_hedge_org ON fx_hedges(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_hedge_status ON fx_hedges(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_hedge_pair ON fx_hedges(organization_id, currency_pair)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_hedge_maturity ON fx_hedges(organization_id, maturity_date)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fx_hedge_relationships (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        exposure_id UUID NOT NULL REFERENCES fx_exposures(id) ON DELETE RESTRICT,
        hedge_id UUID NOT NULL REFERENCES fx_hedges(id) ON DELETE RESTRICT,
        hedge_ratio NUMERIC(5,2) NOT NULL DEFAULT 100
          CHECK (hedge_ratio >= 0 AND hedge_ratio <= 100),
        effectiveness_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
        effectiveness_result VARCHAR(20) NOT NULL DEFAULT 'effective'
          CHECK (effectiveness_result IN ('effective','ineffective','watch')),
        last_tested_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_fx_hedge_relationship UNIQUE (organization_id, exposure_id, hedge_id)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_hedge_rel_org ON fx_hedge_relationships(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_hedge_rel_exposure ON fx_hedge_relationships(organization_id, exposure_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_hedge_rel_hedge ON fx_hedge_relationships(organization_id, hedge_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fx_hedge_effectiveness_tests (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        relationship_id UUID NOT NULL REFERENCES fx_hedge_relationships(id) ON DELETE RESTRICT,
        test_date TIMESTAMPTZ NOT NULL,
        method VARCHAR(40) NOT NULL,
        effectiveness_percent NUMERIC(5,2) NOT NULL
          CHECK (effectiveness_percent >= 0 AND effectiveness_percent <= 200),
        result VARCHAR(20) NOT NULL
          CHECK (result IN ('effective','ineffective','watch')),
        detail TEXT,
        tested_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_hedge_test_org ON fx_hedge_effectiveness_tests(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_hedge_test_rel ON fx_hedge_effectiveness_tests(organization_id, relationship_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_hedge_test_date ON fx_hedge_effectiveness_tests(organization_id, test_date)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fx_mark_to_market (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        hedge_id UUID NOT NULL REFERENCES fx_hedges(id) ON DELETE RESTRICT,
        valuation_date TIMESTAMPTZ NOT NULL,
        market_rate NUMERIC(10,6) NOT NULL,
        mtm_value NUMERIC(18,2) NOT NULL,
        unrealized_pl NUMERIC(18,2) NOT NULL DEFAULT 0,
        realized_pl NUMERIC(18,2) NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_mtm_org ON fx_mark_to_market(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_mtm_hedge ON fx_mark_to_market(organization_id, hedge_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fx_mtm_date ON fx_mark_to_market(organization_id, valuation_date)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS fx_mark_to_market`);
    await runner.query(`DROP TABLE IF EXISTS fx_hedge_effectiveness_tests`);
    await runner.query(`DROP TABLE IF EXISTS fx_hedge_relationships`);
    await runner.query(`DROP TABLE IF EXISTS fx_hedges`);
    await runner.query(`DROP TABLE IF EXISTS fx_exposures`);
  }
}
