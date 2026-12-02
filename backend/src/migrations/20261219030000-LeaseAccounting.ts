import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lease Accounting & Right-of-Use Assets.
 *
 * Tables:
 *   lease_contracts  - lease terms, measurement and classification
 *   lease_payments   - generated cash payment obligations
 *   lease_schedules  - period liability/ROU amortisation rows
 *   lease_events     - append-only lifecycle timeline
 */
export class LeaseAccounting20261219030000 implements MigrationInterface {
  name = 'LeaseAccounting20261219030000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lease_contracts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        lessor_name VARCHAR(200) NOT NULL,
        asset_description VARCHAR(300) NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL CHECK (end_date > start_date),
        payment_amount NUMERIC(16,2) NOT NULL CHECK (payment_amount > 0),
        payment_frequency VARCHAR(20) NOT NULL DEFAULT 'monthly'
          CHECK (payment_frequency IN ('monthly','quarterly','annual')),
        annual_discount_rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (annual_discount_rate_pct >= 0),
        initial_direct_costs NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (initial_direct_costs >= 0),
        restoration_cost NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (restoration_cost >= 0),
        fair_value NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (fair_value >= 0),
        useful_life_months INTEGER NOT NULL DEFAULT 0 CHECK (useful_life_months >= 0),
        low_value BOOLEAN NOT NULL DEFAULT FALSE,
        lease_type VARCHAR(20) NOT NULL DEFAULT 'operating'
          CHECK (lease_type IN ('finance','operating','short_term','low_value')),
        initial_liability NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (initial_liability >= 0),
        rou_asset NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (rou_asset >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','remeasured','terminated','completed')),
        activated_at TIMESTAMPTZ,
        terminated_at TIMESTAMPTZ,
        termination_gain_loss NUMERIC(18,2) NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_lease_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_lease_org ON lease_contracts(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_lease_status ON lease_contracts(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lease_payments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        lease_id UUID NOT NULL REFERENCES lease_contracts(id) ON DELETE CASCADE,
        due_date DATE NOT NULL,
        amount NUMERIC(16,2) NOT NULL CHECK (amount >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
          CHECK (status IN ('scheduled','paid','waived','skipped')),
        paid_at TIMESTAMPTZ,
        payment_reference VARCHAR(120),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_lease_payment_org ON lease_payments(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_lease_payment_lease ON lease_payments(organization_id, lease_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_lease_payment_due ON lease_payments(organization_id, due_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_lease_payment_status ON lease_payments(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lease_schedules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        lease_id UUID NOT NULL REFERENCES lease_contracts(id) ON DELETE CASCADE,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        opening_liability NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (opening_liability >= 0),
        interest NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (interest >= 0),
        principal NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (principal >= 0),
        closing_liability NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (closing_liability >= 0),
        rou_opening NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (rou_opening >= 0),
        depreciation NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (depreciation >= 0),
        rou_closing NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (rou_closing >= 0),
        posted BOOLEAN NOT NULL DEFAULT FALSE,
        posted_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_lease_schedule_period UNIQUE (organization_id, lease_id, period)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_lease_sched_org ON lease_schedules(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_lease_sched_posted ON lease_schedules(organization_id, posted)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lease_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        lease_id UUID NOT NULL REFERENCES lease_contracts(id) ON DELETE CASCADE,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_lease_event_org ON lease_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_lease_event_lease ON lease_events(organization_id, lease_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS lease_events`);
    await runner.query(`DROP TABLE IF EXISTS lease_schedules`);
    await runner.query(`DROP TABLE IF EXISTS lease_payments`);
    await runner.query(`DROP TABLE IF EXISTS lease_contracts`);
  }
}
