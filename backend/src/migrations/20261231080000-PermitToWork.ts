import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Permit-to-Work & Job Safety Management.
 *
 * Six additive tables covering controlled-activity permits, lock-out/tag-out
 * isolation programmes, atmospheric gas testing, job safety analysis steps,
 * multi-role approval decisions and permit closeout records.
 * PostgreSQL only; SQLite development builds the schema from the entities.
 */
export class PermitToWork20261231080000 implements MigrationInterface {
  name = 'PermitToWork20261231080000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pw_permits (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        permit_number VARCHAR(40) NOT NULL,
        permit_type VARCHAR(24) NOT NULL DEFAULT 'cold_work'
          CHECK (permit_type IN ('hot_work','confined_space','work_at_height','electrical','excavation','lifting','cold_work','ground_disturbance')),
        work_order_ref VARCHAR(120) NOT NULL DEFAULT '',
        title VARCHAR(240) NOT NULL DEFAULT '',
        work_location VARCHAR(240) NOT NULL DEFAULT '',
        work_area VARCHAR(160) NOT NULL DEFAULT '',
        contractor_company VARCHAR(200) NOT NULL DEFAULT '',
        contractor_contact VARCHAR(160) NOT NULL DEFAULT '',
        crew_size INTEGER NOT NULL DEFAULT 0 CHECK (crew_size >= 0),
        risk_level VARCHAR(16) NOT NULL DEFAULT 'low'
          CHECK (risk_level IN ('low','medium','high','extreme')),
        valid_from TIMESTAMPTZ,
        valid_to TIMESTAMPTZ,
        fire_watch_required BOOLEAN NOT NULL DEFAULT FALSE,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','pending_approval','active','suspended','closed','cancelled','expired')),
        requested_by VARCHAR(100),
        requested_by_name VARCHAR(200) NOT NULL DEFAULT '',
        activated_at TIMESTAMPTZ,
        suspended_at TIMESTAMPTZ,
        resumed_at TIMESTAMPTZ,
        closed_at TIMESTAMPTZ,
        cancelled_at TIMESTAMPTZ,
        expired_at TIMESTAMPTZ,
        suspension_reason TEXT NOT NULL DEFAULT '',
        cancellation_reason TEXT NOT NULL DEFAULT '',
        last_gas_test_at TIMESTAMPTZ,
        jsa_step_count INTEGER NOT NULL DEFAULT 0,
        isolation_required_count INTEGER NOT NULL DEFAULT 0,
        isolation_verified_count INTEGER NOT NULL DEFAULT 0,
        jsa_max_residual_rating INTEGER NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_pw_permit_number ON pw_permits(organization_id, permit_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_permit_org_status ON pw_permits(organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_permit_org_valid_to ON pw_permits(organization_id, valid_to)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_permit_org_type ON pw_permits(organization_id, permit_type, risk_level)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_permit_org_contractor ON pw_permits(organization_id, contractor_company)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_permit_org_work_order ON pw_permits(organization_id, work_order_ref)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_permit_org_requester ON pw_permits(organization_id, requested_by)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pw_isolations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        permit_id UUID NOT NULL REFERENCES pw_permits(id) ON DELETE CASCADE,
        energy_type VARCHAR(16) NOT NULL
          CHECK (energy_type IN ('electrical','mechanical','hydraulic','pneumatic','thermal','chemical','gravity','radiation')),
        isolation_point VARCHAR(200) NOT NULL DEFAULT '',
        lock_number VARCHAR(80) NOT NULL DEFAULT '',
        tag_number VARCHAR(80) NOT NULL DEFAULT '',
        verification_method VARCHAR(120) NOT NULL DEFAULT '',
        status VARCHAR(16) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','applied','verified','removed')),
        applied_by VARCHAR(100),
        applied_by_name VARCHAR(200) NOT NULL DEFAULT '',
        applied_at TIMESTAMPTZ,
        verified_by VARCHAR(100),
        verified_by_name VARCHAR(200) NOT NULL DEFAULT '',
        verified_at TIMESTAMPTZ,
        removed_by VARCHAR(100),
        removed_by_name VARCHAR(200) NOT NULL DEFAULT '',
        removed_at TIMESTAMPTZ,
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_isolation_org_permit ON pw_isolations(organization_id, permit_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_isolation_org_status ON pw_isolations(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_isolation_org_energy ON pw_isolations(organization_id, energy_type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pw_gas_tests (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        permit_id UUID NOT NULL REFERENCES pw_permits(id) ON DELETE CASCADE,
        gas_type VARCHAR(8) NOT NULL
          CHECK (gas_type IN ('O2','LEL','H2S','CO','CO2','NH3')),
        reading NUMERIC(18,4) NOT NULL DEFAULT 0,
        units VARCHAR(20) NOT NULL DEFAULT '%VOL',
        measured_at TIMESTAMPTZ,
        tester_id VARCHAR(100),
        tester_name VARCHAR(200) NOT NULL DEFAULT '',
        threshold_min NUMERIC(18,4) NOT NULL DEFAULT 0,
        threshold_max NUMERIC(18,4) NOT NULL DEFAULT 0,
        passed BOOLEAN NOT NULL DEFAULT FALSE,
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_pw_gas_bounds CHECK (threshold_max >= threshold_min)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_gas_org_permit ON pw_gas_tests(organization_id, permit_id, measured_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_gas_org_type ON pw_gas_tests(organization_id, gas_type, passed)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pw_jsa_steps (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        permit_id UUID NOT NULL REFERENCES pw_permits(id) ON DELETE CASCADE,
        step_number INTEGER NOT NULL DEFAULT 1,
        task VARCHAR(240) NOT NULL DEFAULT '',
        hazard VARCHAR(240) NOT NULL DEFAULT '',
        severity INTEGER NOT NULL DEFAULT 1 CHECK (severity >= 1 AND severity <= 5),
        likelihood INTEGER NOT NULL DEFAULT 1 CHECK (likelihood >= 1 AND likelihood <= 5),
        risk_rating INTEGER NOT NULL DEFAULT 1 CHECK (risk_rating >= 0),
        controls TEXT NOT NULL DEFAULT '',
        residual_severity INTEGER NOT NULL DEFAULT 1 CHECK (residual_severity >= 1 AND residual_severity <= 5),
        residual_likelihood INTEGER NOT NULL DEFAULT 1 CHECK (residual_likelihood >= 1 AND residual_likelihood <= 5),
        residual_rating INTEGER NOT NULL DEFAULT 1
          CHECK (residual_rating >= 0 AND residual_rating <= risk_rating),
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_jsa_org_permit ON pw_jsa_steps(organization_id, permit_id, step_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_jsa_org_rating ON pw_jsa_steps(organization_id, residual_rating)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pw_approvals (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        permit_id UUID NOT NULL REFERENCES pw_permits(id) ON DELETE CASCADE,
        approver_role VARCHAR(32) NOT NULL
          CHECK (approver_role IN ('area_owner','safety_officer','operations','electrical_authority','shift_supervisor')),
        approver_id VARCHAR(100),
        approver_name VARCHAR(200) NOT NULL DEFAULT '',
        decision VARCHAR(16) NOT NULL DEFAULT 'pending'
          CHECK (decision IN ('approved','rejected','pending')),
        comments TEXT NOT NULL DEFAULT '',
        decided_at TIMESTAMPTZ,
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_pw_approval_role ON pw_approvals(organization_id, permit_id, approver_role)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_approval_org_decision ON pw_approvals(organization_id, decision)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pw_closeouts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        permit_id UUID NOT NULL REFERENCES pw_permits(id) ON DELETE CASCADE,
        entry_at TIMESTAMPTZ,
        work_completed_at TIMESTAMPTZ,
        isolations_removed_all BOOLEAN NOT NULL DEFAULT FALSE,
        area_cleaned BOOLEAN NOT NULL DEFAULT FALSE,
        equipment_restored BOOLEAN NOT NULL DEFAULT FALSE,
        fire_watch_minutes INTEGER NOT NULL DEFAULT 0 CHECK (fire_watch_minutes >= 0),
        closed_by VARCHAR(100),
        closed_by_name VARCHAR(200) NOT NULL DEFAULT '',
        closed_at TIMESTAMPTZ,
        time_on_permit_minutes INTEGER NOT NULL DEFAULT 0 CHECK (time_on_permit_minutes >= 0),
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`ALTER TABLE pw_closeouts ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_pw_closeout_permit ON pw_closeouts(organization_id, permit_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pw_closeout_org_closed ON pw_closeouts(organization_id, closed_at)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS pw_closeouts`);
    await runner.query(`DROP TABLE IF EXISTS pw_approvals`);
    await runner.query(`DROP TABLE IF EXISTS pw_jsa_steps`);
    await runner.query(`DROP TABLE IF EXISTS pw_gas_tests`);
    await runner.query(`DROP TABLE IF EXISTS pw_isolations`);
    await runner.query(`DROP TABLE IF EXISTS pw_permits`);
  }
}