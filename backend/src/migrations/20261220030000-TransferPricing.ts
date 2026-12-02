import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Transfer Pricing & Arm's-Length Compliance.
 *
 * Tables:
 *   transfer_pricing_policies     - method, tested party and target margin
 *   transfer_pricing_transactions - related-party flows tested against policy
 *   transfer_pricing_benchmarks   - comparable set for the interquartile range
 *   transfer_pricing_events       - append-only compliance timeline
 */
export class TransferPricing20261220030000 implements MigrationInterface {
  name = 'TransferPricing20261220030000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS transfer_pricing_policies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        method VARCHAR(20) NOT NULL DEFAULT 'tnmm'
          CHECK (method IN ('cup','cost_plus','resale_minus','tnmm','profit_split')),
        tested_party VARCHAR(200) NOT NULL,
        target_margin_pct NUMERIC(9,4) NOT NULL DEFAULT 0 CHECK (target_margin_pct >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','reviewed','retired')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tp_policy_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_policy_org ON transfer_pricing_policies(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_policy_status ON transfer_pricing_policies(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS transfer_pricing_transactions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        policy_id UUID NOT NULL REFERENCES transfer_pricing_policies(id) ON DELETE CASCADE,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        from_entity VARCHAR(200) NOT NULL,
        to_entity VARCHAR(200) NOT NULL,
        item_description VARCHAR(300) NOT NULL,
        amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        cost_basis NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (cost_basis >= 0),
        tested_margin_pct NUMERIC(12,6) NOT NULL DEFAULT 0,
        within_range BOOLEAN NOT NULL DEFAULT TRUE,
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_txn_org ON transfer_pricing_transactions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_txn_policy ON transfer_pricing_transactions(organization_id, policy_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_txn_period ON transfer_pricing_transactions(organization_id, period)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS transfer_pricing_benchmarks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        policy_id UUID NOT NULL REFERENCES transfer_pricing_policies(id) ON DELETE CASCADE,
        comparable_name VARCHAR(200) NOT NULL,
        value NUMERIC(12,6) NOT NULL DEFAULT 0,
        source VARCHAR(120),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_bench_org ON transfer_pricing_benchmarks(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_bench_policy ON transfer_pricing_benchmarks(organization_id, policy_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS transfer_pricing_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        policy_id UUID NOT NULL REFERENCES transfer_pricing_policies(id) ON DELETE CASCADE,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_event_org ON transfer_pricing_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_event_policy ON transfer_pricing_events(organization_id, policy_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS transfer_pricing_events`);
    await runner.query(`DROP TABLE IF EXISTS transfer_pricing_benchmarks`);
    await runner.query(`DROP TABLE IF EXISTS transfer_pricing_transactions`);
    await runner.query(`DROP TABLE IF EXISTS transfer_pricing_policies`);
  }
}