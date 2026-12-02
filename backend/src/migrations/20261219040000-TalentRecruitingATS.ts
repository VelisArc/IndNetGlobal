import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Talent Acquisition & Applicant Tracking System.
 *
 * Tables:
 *   recruiting_requisitions   - governed, budgeted job openings
 *   recruiting_candidates     - deduplicated talent pool
 *   recruiting_applications   - candidate progression through a requisition
 *   recruiting_interviews     - structured interview scorecards
 *   recruiting_offers         - compensated offers with acceptance lifecycle
 *   recruiting_events         - append-only entity timeline
 */
export class TalentRecruitingATS20261219040000 implements MigrationInterface {
  name = 'TalentRecruitingATS20261219040000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS recruiting_requisitions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        title VARCHAR(200) NOT NULL,
        department VARCHAR(120),
        location VARCHAR(120),
        employment_type VARCHAR(20) NOT NULL DEFAULT 'full_time'
          CHECK (employment_type IN ('full_time','part_time','contract','intern','apprentice')),
        openings INTEGER NOT NULL DEFAULT 1 CHECK (openings > 0),
        filled INTEGER NOT NULL DEFAULT 0 CHECK (filled >= 0),
        budget_min NUMERIC(12,2),
        budget_max NUMERIC(12,2),
        currency VARCHAR(10),
        hiring_manager VARCHAR(120),
        target_date DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','open','on_hold','closed','cancelled')),
        onboarding_course_id UUID,
        description TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_recruiting_requisition_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_req_org ON recruiting_requisitions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_req_status ON recruiting_requisitions(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS recruiting_candidates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        ref VARCHAR(100) NOT NULL,
        name VARCHAR(200) NOT NULL,
        email VARCHAR(200) NOT NULL,
        phone VARCHAR(40),
        source VARCHAR(80),
        location VARCHAR(120),
        current_employer VARCHAR(200),
        current_title VARCHAR(200),
        expected_salary NUMERIC(12,2),
        tags VARCHAR(100),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','hired','rejected','withdrawn','blacklisted')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_recruiting_candidate_email UNIQUE (organization_id, email)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_candidate_org ON recruiting_candidates(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_candidate_status ON recruiting_candidates(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS recruiting_applications (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        requisition_id UUID NOT NULL REFERENCES recruiting_requisitions(id) ON DELETE RESTRICT,
        candidate_id UUID NOT NULL REFERENCES recruiting_candidates(id) ON DELETE RESTRICT,
        stage VARCHAR(20) NOT NULL DEFAULT 'applied'
          CHECK (stage IN ('applied','screen','assess','interview','offer','hired','rejected','withdrawn')),
        rating NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 100),
        source VARCHAR(80),
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        decided_at TIMESTAMPTZ,
        rejection_reason TEXT,
        cover_note TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_app_org ON recruiting_applications(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_app_requisition ON recruiting_applications(organization_id, requisition_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_app_candidate ON recruiting_applications(organization_id, candidate_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_app_stage ON recruiting_applications(organization_id, stage)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS recruiting_interviews (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        application_id UUID NOT NULL REFERENCES recruiting_applications(id) ON DELETE RESTRICT,
        round INTEGER NOT NULL DEFAULT 1 CHECK (round > 0),
        type VARCHAR(20) NOT NULL DEFAULT 'technical'
          CHECK (type IN ('phone','technical','behavioural','panel','onsite')),
        scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        interviewer VARCHAR(120),
        status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
          CHECK (status IN ('scheduled','completed','cancelled','no_show')),
        score NUMERIC(5,2),
        recommendation VARCHAR(20)
          CHECK (recommendation IN ('strong_hire','hire','no_hire','strong_no_hire')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_interview_org ON recruiting_interviews(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_interview_app ON recruiting_interviews(organization_id, application_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS recruiting_offers (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        application_id UUID NOT NULL REFERENCES recruiting_applications(id) ON DELETE RESTRICT,
        offer_number VARCHAR(60) NOT NULL,
        salary NUMERIC(12,2) NOT NULL DEFAULT 0,
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        joining_date DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','approved','sent','accepted','declined','withdrawn')),
        sent_at TIMESTAMPTZ,
        responded_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_recruiting_offer_number UNIQUE (organization_id, offer_number)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_offer_org ON recruiting_offers(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_offer_app ON recruiting_offers(organization_id, application_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_offer_status ON recruiting_offers(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS recruiting_events (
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
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_event_org ON recruiting_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_recruiting_event_entity ON recruiting_events(organization_id, entity_type, entity_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS recruiting_events`);
    await runner.query(`DROP TABLE IF EXISTS recruiting_offers`);
    await runner.query(`DROP TABLE IF EXISTS recruiting_interviews`);
    await runner.query(`DROP TABLE IF EXISTS recruiting_applications`);
    await runner.query(`DROP TABLE IF EXISTS recruiting_candidates`);
    await runner.query(`DROP TABLE IF EXISTS recruiting_requisitions`);
  }
}
