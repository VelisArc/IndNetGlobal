import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Grants Management - additive migration.
 *
 * Tables:
 *   grant_programs      - governed funding programs with budgets
 *   grant_applications  - applicant submissions per program
 *   grant_awards        - awarded amounts and disbursement tracking
 *   grant_milestones    - milestone schedule per award
 *   grant_compliance    - reporting and compliance obligations
 *   grant_events        - append-only entity timeline
 */
export class GrantsManagement20261231010000 implements MigrationInterface {
  name = 'GrantsManagement20261231010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS grant_programs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        title VARCHAR(200) NOT NULL,
        type VARCHAR(80),
        description TEXT,
        funder VARCHAR(120),
        total_budget NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (total_budget >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed','archived')),
        opens_at DATE,
        closes_at DATE,
        owner VARCHAR(120),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_grant_program_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_program_org ON grant_programs(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_program_status ON grant_programs(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS grant_applications (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        program_id UUID NOT NULL REFERENCES grant_programs(id) ON DELETE RESTRICT,
        applicant_name VARCHAR(200) NOT NULL,
        applicant_email VARCHAR(200) NOT NULL,
        applicant_ref VARCHAR(100) NOT NULL,
        proposal_title VARCHAR(500),
        proposal_summary TEXT,
        requested_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (requested_amount >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','under_review','awarded','rejected','withdrawn')),
        submitted_at DATE,
        decision_at DATE,
        decision_reason TEXT,
        reviewer VARCHAR(120),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_grant_application_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_application_org ON grant_applications(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_application_program ON grant_applications(organization_id, program_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_application_status ON grant_applications(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS grant_awards (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        application_id UUID NOT NULL REFERENCES grant_applications(id) ON DELETE RESTRICT,
        awarded_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (awarded_amount >= 0),
        disbursed_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (disbursed_amount >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','on_hold','completed','terminated','clawed_back')),
        start_date DATE,
        end_date DATE,
        close_out_due DATE,
        reporting_cadence VARCHAR(40) NOT NULL DEFAULT 'quarterly',
        grant_manager VARCHAR(120),
        terms_conditions TEXT,
        termination_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_grant_award_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_award_org ON grant_awards(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_award_application ON grant_awards(organization_id, application_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_award_status ON grant_awards(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS grant_milestones (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        award_id UUID NOT NULL REFERENCES grant_awards(id) ON DELETE RESTRICT,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
        due_date DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','submitted','accepted','rejected','overdue')),
        submitted_at DATE,
        accepted_at DATE,
        reviewer VARCHAR(120),
        outcome_notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_milestone_org ON grant_milestones(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_milestone_award ON grant_milestones(organization_id, award_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_milestone_status ON grant_milestones(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_milestone_due ON grant_milestones(organization_id, due_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS grant_compliance (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        award_id UUID NOT NULL REFERENCES grant_awards(id) ON DELETE RESTRICT,
        obligation_title VARCHAR(200) NOT NULL,
        description TEXT,
        due_date DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','submitted','accepted','overdue','waived')),
        submitted_at DATE,
        evidence_ref VARCHAR(200),
        reviewer VARCHAR(120),
        waiver_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_compliance_org ON grant_compliance(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_compliance_award ON grant_compliance(organization_id, award_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_compliance_status ON grant_compliance(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_compliance_due ON grant_compliance(organization_id, due_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS grant_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        entity_type VARCHAR(60) NOT NULL,
        entity_id UUID NOT NULL,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_event_org ON grant_events(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_grant_event_entity ON grant_events(organization_id, entity_type, entity_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS grant_events`);
    await runner.query(`DROP TABLE IF EXISTS grant_compliance`);
    await runner.query(`DROP TABLE IF EXISTS grant_milestones`);
    await runner.query(`DROP TABLE IF EXISTS grant_awards`);
    await runner.query(`DROP TABLE IF EXISTS grant_applications`);
    await runner.query(`DROP TABLE IF EXISTS grant_programs`);
  }
}
