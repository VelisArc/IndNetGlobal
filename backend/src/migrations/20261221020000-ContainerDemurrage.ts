import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Container Demurrage & Detention Management.
 *
 * Tables:
 *   containers          - import/export containers with free-time & per-diem
 *   container_events    - terminal/gate milestones driving the clock
 *   demurrage_accruals  - computed/posted charge lines per container & type
 */
export class ContainerDemurrage20261221020000 implements MigrationInterface {
  name = 'ContainerDemurrage20261221020000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS containers (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        number VARCHAR(40) NOT NULL,
        type VARCHAR(20) NOT NULL DEFAULT '40HC',
        booking_ref VARCHAR(120),
        shipment_ref VARCHAR(120),
        port VARCHAR(120),
        terminal VARCHAR(120),
        status VARCHAR(20) NOT NULL DEFAULT 'in_transit'
          CHECK (status IN ('in_transit','discharged','on_dwell','gate_out','returned','closed')),
        free_time_days INTEGER NOT NULL DEFAULT 5 CHECK (free_time_days >= 0),
        last_free_day DATE,
        demurrage_rate_per_day NUMERIC(12,2) NOT NULL DEFAULT 0
          CHECK (demurrage_rate_per_day >= 0),
        detention_rate_per_day NUMERIC(12,2) NOT NULL DEFAULT 0
          CHECK (detention_rate_per_day >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_container_number UNIQUE (organization_id, number)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_container_org ON containers(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_container_status ON containers(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_container_free_day ON containers(organization_id, last_free_day)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS container_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        container_id UUID NOT NULL REFERENCES containers(id) ON DELETE CASCADE,
        event_type VARCHAR(30) NOT NULL
          CHECK (event_type IN ('discharge','gate_in','gate_out','empty_return','hold','available')),
        location VARCHAR(120),
        occurred_at TIMESTAMPTZ NOT NULL,
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_container_event_org ON container_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_container_event_container ON container_events(organization_id, container_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS demurrage_accruals (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        container_id UUID NOT NULL REFERENCES containers(id) ON DELETE CASCADE,
        charge_type VARCHAR(20) NOT NULL
          CHECK (charge_type IN ('demurrage','detention')),
        free_days INTEGER NOT NULL DEFAULT 0 CHECK (free_days >= 0),
        billable_days INTEGER NOT NULL DEFAULT 0 CHECK (billable_days >= 0),
        rate_per_day NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (rate_per_day >= 0),
        amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        status VARCHAR(20) NOT NULL DEFAULT 'accrued'
          CHECK (status IN ('accrued','waived','billed')),
        as_of DATE NOT NULL,
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_demurrage_accrual_day UNIQUE (organization_id, container_id, charge_type, as_of)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_demurrage_accrual_org ON demurrage_accruals(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_demurrage_accrual_container ON demurrage_accruals(organization_id, container_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_demurrage_accrual_status ON demurrage_accruals(organization_id, status)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS demurrage_accruals`);
    await runner.query(`DROP TABLE IF EXISTS container_events`);
    await runner.query(`DROP TABLE IF EXISTS containers`);
  }
}