import { MigrationInterface, QueryRunner } from 'typeorm';

export class TimeTracking20261220020000 implements MigrationInterface {
  name = 'TimeTracking20261220020000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS time_entries (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        user_id UUID NOT NULL,
        entry_date DATE NOT NULL,
        start_time TIMESTAMPTZ NOT NULL,
        end_time TIMESTAMPTZ,
        break_minutes INTEGER NOT NULL DEFAULT 0,
        hours NUMERIC(6,2) NOT NULL DEFAULT 0,
        type VARCHAR(20) NOT NULL DEFAULT 'regular' CHECK (type IN ('regular','overtime','pto','holiday','break')),
        status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open','submitted','approved','rejected','locked')),
        project_code VARCHAR(64),
        task_code VARCHAR(64),
        description TEXT,
        is_clock_in BOOLEAN NOT NULL DEFAULT false,
        clock_in_location VARCHAR(500),
        clock_in_ip VARCHAR(100),
        approved_by UUID,
        approved_at TIMESTAMPTZ,
        rejection_reason TEXT,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_time_entries_org ON time_entries(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_time_entries_org_user ON time_entries(organization_id, user_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_time_entries_org_date ON time_entries(organization_id, entry_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_time_entries_org_status ON time_entries(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS time_sheets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        user_id UUID NOT NULL,
        week_start DATE NOT NULL,
        week_end DATE NOT NULL,
        total_hours NUMERIC(8,2) NOT NULL DEFAULT 0,
        regular_hours NUMERIC(8,2) NOT NULL DEFAULT 0,
        overtime_hours NUMERIC(8,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved','rejected','locked')),
        submitted_at TIMESTAMPTZ,
        approved_by UUID,
        approved_at TIMESTAMPTZ,
        rejection_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_time_sheets_org ON time_sheets(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_time_sheets_org_user ON time_sheets(organization_id, user_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_time_sheets_org_week ON time_sheets(organization_id, week_start)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS time_off_requests (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        user_id UUID NOT NULL,
        request_number VARCHAR(32) NOT NULL UNIQUE,
        type VARCHAR(20) NOT NULL CHECK (type IN ('vacation','sick','personal','bereavement','jury_duty','other')),
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        total_days NUMERIC(5,2) NOT NULL DEFAULT 0,
        reason TEXT NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
        reviewed_by UUID,
        reviewed_at TIMESTAMPTZ,
        reviewer_comments TEXT,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_time_off_requests_org ON time_off_requests(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_time_off_requests_org_user ON time_off_requests(organization_id, user_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_time_off_requests_org_status ON time_off_requests(organization_id, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS time_off_requests`);
    await runner.query(`DROP TABLE IF EXISTS time_sheets`);
    await runner.query(`DROP TABLE IF EXISTS time_entries`);
  }
}
