import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Job Costing & Earned Value Management.
 *
 * Tables:
 *   cost_jobs           - budget baseline, contract value and progress
 *   cost_job_entries    - posted actual cost by type and period
 *   cost_job_milestones - planned value milestones for schedule measurement
 *   cost_job_events     - append-only lifecycle timeline
 */
export class JobCosting20261220050000 implements MigrationInterface {
  name = 'JobCosting20261220050000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cost_jobs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        customer VARCHAR(200),
        budget_at_completion NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (budget_at_completion >= 0),
        contract_value NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (contract_value >= 0),
        percent_complete NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (percent_complete >= 0 AND percent_complete <= 100),
        start_date DATE,
        due_date DATE,
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        status VARCHAR(20) NOT NULL DEFAULT 'planned'
          CHECK (status IN ('planned','in_progress','on_hold','completed','cancelled')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cost_job_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cj_org ON cost_jobs(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cj_status ON cost_jobs(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cost_job_entries (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        job_id UUID NOT NULL REFERENCES cost_jobs(id) ON DELETE CASCADE,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        cost_type VARCHAR(20) NOT NULL DEFAULT 'material'
          CHECK (cost_type IN ('labor','material','subcontract','equipment','overhead')),
        amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
        reference VARCHAR(200),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cj_entry_org ON cost_job_entries(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cj_entry_job ON cost_job_entries(organization_id, job_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cj_entry_period ON cost_job_entries(organization_id, period)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cost_job_milestones (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        job_id UUID NOT NULL REFERENCES cost_jobs(id) ON DELETE CASCADE,
        name VARCHAR(200) NOT NULL,
        planned_value NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (planned_value >= 0),
        planned_pct NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (planned_pct >= 0 AND planned_pct <= 100),
        achieved BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cj_ms_org ON cost_job_milestones(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cj_ms_job ON cost_job_milestones(organization_id, job_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cost_job_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        job_id UUID NOT NULL REFERENCES cost_jobs(id) ON DELETE CASCADE,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cj_event_org ON cost_job_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cj_event_job ON cost_job_events(organization_id, job_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS cost_job_events`);
    await runner.query(`DROP TABLE IF EXISTS cost_job_milestones`);
    await runner.query(`DROP TABLE IF EXISTS cost_job_entries`);
    await runner.query(`DROP TABLE IF EXISTS cost_jobs`);
  }
}