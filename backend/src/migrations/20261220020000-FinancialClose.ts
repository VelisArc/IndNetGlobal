import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Financial Period Close Management.
 *
 * Tables:
 *   close_periods   - close calendar and lifecycle state
 *   close_tasks     - close checklist tasks per period
 *   close_signoffs  - role-based close attestations
 *   close_locks     - module-level post-close locks
 */
export class FinancialClose20261220020000 implements MigrationInterface {
  name = 'FinancialClose20261220020000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS close_periods (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        fiscal_year INTEGER NOT NULL CHECK (fiscal_year BETWEEN 2000 AND 2100),
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        start_date DATE NOT NULL,
        end_date DATE NOT NULL CHECK (end_date > start_date),
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','closing','closed','locked')),
        closed_at TIMESTAMPTZ,
        closed_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_close_period UNIQUE (organization_id, period)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_close_period_org ON close_periods(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_close_period_status ON close_periods(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS close_tasks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        period_id UUID NOT NULL REFERENCES close_periods(id) ON DELETE CASCADE,
        name VARCHAR(200) NOT NULL,
        category VARCHAR(80) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','in_progress','done','blocked')),
        assignee_id VARCHAR(100),
        due_date DATE,
        completed_at TIMESTAMPTZ,
        evidence TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_close_task_org ON close_tasks(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_close_task_period ON close_tasks(organization_id, period_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_close_task_status ON close_tasks(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS close_signoffs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        period_id UUID NOT NULL REFERENCES close_periods(id) ON DELETE CASCADE,
        role VARCHAR(80) NOT NULL,
        signed_by VARCHAR(100) NOT NULL,
        signed_at TIMESTAMPTZ NOT NULL,
        notes TEXT,
        CONSTRAINT uq_close_signoff_role UNIQUE (organization_id, period_id, role)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_close_signoff_org ON close_signoffs(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_close_signoff_period ON close_signoffs(organization_id, period_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS close_locks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        period_id UUID NOT NULL REFERENCES close_periods(id) ON DELETE CASCADE,
        module VARCHAR(60) NOT NULL,
        locked BOOLEAN NOT NULL DEFAULT TRUE,
        locked_by VARCHAR(100),
        locked_at TIMESTAMPTZ,
        CONSTRAINT uq_close_lock_module UNIQUE (organization_id, period_id, module)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_close_lock_org ON close_locks(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_close_lock_period ON close_locks(organization_id, period_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS close_locks`);
    await runner.query(`DROP TABLE IF EXISTS close_signoffs`);
    await runner.query(`DROP TABLE IF EXISTS close_tasks`);
    await runner.query(`DROP TABLE IF EXISTS close_periods`);
  }
}
