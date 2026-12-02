import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Joint Venture & Partnership Management.
 *
 * Tables:
 *   jv_ventures       - venture header, status and health
 *   jv_partners       - partner cap table and capital account
 *   jv_contributions  - capital contributions ledger
 *   jv_distributions  - waterfall profit distributions
 *   jv_events         - append-only lifecycle timeline
 */
export class JointVenture20261220010000 implements MigrationInterface {
  name = 'JointVenture20261220010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS jv_ventures (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        purpose VARCHAR(400) NOT NULL DEFAULT '',
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        formation_date DATE NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','diluted','terminated','liquidated')),
        health_score INTEGER NOT NULL DEFAULT 0 CHECK (health_score >= 0 AND health_score <= 100),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_jv_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_jv_org ON jv_ventures(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_jv_status ON jv_ventures(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS jv_partners (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        venture_id UUID NOT NULL REFERENCES jv_ventures(id) ON DELETE CASCADE,
        partner_name VARCHAR(200) NOT NULL,
        ownership_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (ownership_pct >= 0 AND ownership_pct <= 100),
        committed_capital NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (committed_capital >= 0),
        capital_account NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (capital_account >= 0),
        is_operating_partner BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_jv_partner UNIQUE (organization_id, venture_id, partner_name)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_jv_partner_org ON jv_partners(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_jv_partner_venture ON jv_partners(organization_id, venture_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS jv_contributions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        venture_id UUID NOT NULL REFERENCES jv_ventures(id) ON DELETE CASCADE,
        partner_id UUID NOT NULL REFERENCES jv_partners(id) ON DELETE CASCADE,
        contributed_on DATE NOT NULL,
        amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
        type VARCHAR(20) NOT NULL DEFAULT 'cash'
          CHECK (type IN ('cash','asset','loan','guarantee')),
        reference VARCHAR(160),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_jv_contrib_org ON jv_contributions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_jv_contrib_venture ON jv_contributions(organization_id, venture_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_jv_contrib_partner ON jv_contributions(organization_id, partner_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS jv_distributions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        venture_id UUID NOT NULL REFERENCES jv_ventures(id) ON DELETE CASCADE,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        distributable_amount NUMERIC(18,2) NOT NULL CHECK (distributable_amount > 0),
        allocated_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (allocated_amount >= 0),
        allocations JSONB NOT NULL DEFAULT '[]'::jsonb,
        status VARCHAR(20) NOT NULL DEFAULT 'proposed'
          CHECK (status IN ('proposed','approved','paid')),
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_jv_dist_org ON jv_distributions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_jv_dist_venture ON jv_distributions(organization_id, venture_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_jv_dist_status ON jv_distributions(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS jv_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        venture_id UUID NOT NULL REFERENCES jv_ventures(id) ON DELETE CASCADE,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_jv_event_org ON jv_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_jv_event_venture ON jv_events(organization_id, venture_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS jv_events`);
    await runner.query(`DROP TABLE IF EXISTS jv_distributions`);
    await runner.query(`DROP TABLE IF EXISTS jv_contributions`);
    await runner.query(`DROP TABLE IF EXISTS jv_partners`);
    await runner.query(`DROP TABLE IF EXISTS jv_ventures`);
  }
}