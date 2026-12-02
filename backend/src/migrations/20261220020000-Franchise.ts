import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Franchise & Dealership Management.
 *
 * Tables:
 *   franchise_regions     - geographic regions and revenue targets
 *   franchisees           - franchisee agreements and royalty terms
 *   franchise_royalties   - period royalty / fee assessments
 *   franchise_compliance  - weighted compliance reviews
 *   franchise_events      - append-only network timeline
 */
export class Franchise20261220020000 implements MigrationInterface {
  name = 'Franchise20261220020000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS franchise_regions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(160) NOT NULL,
        target_revenue NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (target_revenue >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_franchise_region_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_franchise_region_org ON franchise_regions(organization_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS franchisees (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        region_id UUID REFERENCES franchise_regions(id) ON DELETE SET NULL,
        territory VARCHAR(160),
        initial_fee NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (initial_fee >= 0),
        royalty_rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (royalty_rate_pct >= 0),
        marketing_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (marketing_pct >= 0),
        signed_date DATE NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','suspended','terminated')),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_franchisee_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_franchisee_org ON franchisees(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_franchisee_status ON franchisees(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS franchise_royalties (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        franchisee_id UUID NOT NULL REFERENCES franchisees(id) ON DELETE CASCADE,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        gross_sales NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (gross_sales >= 0),
        royalty_rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (royalty_rate_pct >= 0),
        royalty_amount NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (royalty_amount >= 0),
        marketing_amount NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (marketing_amount >= 0),
        total_due NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (total_due >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','invoiced','paid','waived')),
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_franchise_royalty_period UNIQUE (organization_id, franchisee_id, period)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_franchise_royalty_org ON franchise_royalties(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_franchise_royalty_status ON franchise_royalties(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS franchise_compliance (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        franchisee_id UUID NOT NULL REFERENCES franchisees(id) ON DELETE CASCADE,
        area VARCHAR(120) NOT NULL,
        score NUMERIC(7,2) NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 100),
        weight NUMERIC(7,2) NOT NULL DEFAULT 1 CHECK (weight >= 0),
        reviewed_date DATE NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'compliant'
          CHECK (status IN ('compliant','at_risk','non_compliant')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_franchise_compliance_org ON franchise_compliance(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_franchise_compliance_franchisee ON franchise_compliance(organization_id, franchisee_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS franchise_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        franchisee_id UUID,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_franchise_event_org ON franchise_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_franchise_event_franchisee ON franchise_events(organization_id, franchisee_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS franchise_events`);
    await runner.query(`DROP TABLE IF EXISTS franchise_compliance`);
    await runner.query(`DROP TABLE IF EXISTS franchise_royalties`);
    await runner.query(`DROP TABLE IF EXISTS franchisees`);
    await runner.query(`DROP TABLE IF EXISTS franchise_regions`);
  }
}