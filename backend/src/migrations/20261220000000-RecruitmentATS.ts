import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Recruitment & ATS schema.
 *
 * Tables:
 *   rec_job_requisitions   - open job openings with salary bands
 *   rec_candidates         - candidate master profiles
 *   rec_job_applications   - candidate applications to requisitions
 *   rec_interviews         - scheduled interviews with feedback/scores
 *   rec_offers             - job offers with acceptance lifecycle
 */
export class RecruitmentATS20261220000000 implements MigrationInterface {
  name = 'RecruitmentATS20261220000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rec_job_requisitions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        requisition_code VARCHAR(40) NOT NULL,
        title VARCHAR(200) NOT NULL,
        department VARCHAR(120),
        hiring_manager_id VARCHAR(100),
        employment_type VARCHAR(30) NOT NULL DEFAULT 'full_time'
          CHECK (employment_type IN ('full_time','part_time','contract','intern')),
        experience_level VARCHAR(30) NOT NULL DEFAULT 'mid'
          CHECK (experience_level IN ('intern','associate','mid','senior','lead','executive')),
        description TEXT,
        requirements TEXT,
        responsibilities TEXT,
        salary_min NUMERIC(15,2),
        salary_max NUMERIC(15,2),
        salary_currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        openings_count INTEGER NOT NULL DEFAULT 1 CHECK (openings_count >= 1),
        status VARCHAR(30) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','open','on_hold','closed','filled')),
        target_start_date DATE,
        published_at TIMESTAMPTZ,
        closed_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_rec_requisition_code UNIQUE (organization_id, requisition_code),
        CONSTRAINT ck_rec_salary_range CHECK (salary_min IS NULL OR salary_max IS NULL OR salary_max >= salary_min)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_req_org ON rec_job_requisitions(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_req_status ON rec_job_requisitions(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rec_candidates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        candidate_code VARCHAR(40) NOT NULL,
        full_name VARCHAR(200) NOT NULL,
        email VARCHAR(200) NOT NULL,
        phone VARCHAR(40),
        source VARCHAR(30) NOT NULL DEFAULT 'direct'
          CHECK (source IN ('career_site','job_board','referral','agency','social','direct')),
        status VARCHAR(30) NOT NULL DEFAULT 'new'
          CHECK (status IN ('new','screening','interviewing','offer','hired','rejected','withdrawn')),
        current_employer VARCHAR(200),
        current_designation VARCHAR(200),
        years_of_experience NUMERIC(4,1) NOT NULL DEFAULT 0 CHECK (years_of_experience >= 0),
        expected_salary NUMERIC(15,2),
        expected_currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        resume_url TEXT,
        linkedin_url TEXT,
        portfolio_url TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_rec_candidate_code UNIQUE (organization_id, candidate_code),
        CONSTRAINT uq_rec_candidate_email UNIQUE (organization_id, email)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_cand_org ON rec_candidates(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_cand_status ON rec_candidates(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rec_job_applications (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        application_code VARCHAR(40) NOT NULL,
        requisition_id UUID NOT NULL REFERENCES rec_job_requisitions(id) ON DELETE RESTRICT,
        candidate_id UUID NOT NULL REFERENCES rec_candidates(id) ON DELETE RESTRICT,
        status VARCHAR(30) NOT NULL DEFAULT 'applied'
          CHECK (status IN ('applied','screened','shortlisted','interviewing','offered','hired','rejected','withdrawn')),
        applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        source_channel VARCHAR(100),
        referrer_id VARCHAR(100),
        cover_letter TEXT,
        screening_notes TEXT,
        screened_by VARCHAR(100),
        screened_at TIMESTAMPTZ,
        current_ctc NUMERIC(15,2),
        current_ctc_currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        notice_period_days INTEGER NOT NULL DEFAULT 0 CHECK (notice_period_days >= 0),
        rejection_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_rec_application_code UNIQUE (organization_id, application_code),
        CONSTRAINT uq_rec_one_application_per_req_cand UNIQUE (organization_id, requisition_id, candidate_id)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_app_org ON rec_job_applications(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_app_req ON rec_job_applications(organization_id, requisition_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_app_cand ON rec_job_applications(organization_id, candidate_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_app_status ON rec_job_applications(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rec_interviews (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        interview_code VARCHAR(40) NOT NULL,
        application_id UUID NOT NULL REFERENCES rec_job_applications(id) ON DELETE CASCADE,
        requisition_id UUID NOT NULL REFERENCES rec_job_requisitions(id) ON DELETE RESTRICT,
        candidate_id UUID NOT NULL REFERENCES rec_candidates(id) ON DELETE RESTRICT,
        round VARCHAR(30) NOT NULL DEFAULT 'screening'
          CHECK (round IN ('screening','technical','managerial','hr','final')),
        status VARCHAR(30) NOT NULL DEFAULT 'scheduled'
          CHECK (status IN ('scheduled','completed','cancelled','no_show')),
        interviewer_id VARCHAR(100) NOT NULL,
        interviewer_name VARCHAR(200) NOT NULL,
        scheduled_at TIMESTAMPTZ NOT NULL,
        duration_minutes INTEGER NOT NULL DEFAULT 45 CHECK (duration_minutes BETWEEN 15 AND 480),
        mode VARCHAR(30) NOT NULL DEFAULT 'video',
        location_or_link VARCHAR(300),
        feedback_submitted BOOLEAN NOT NULL DEFAULT FALSE,
        verdict VARCHAR(30)
          CHECK (verdict IN ('strong_hire','hire','no_hire','strong_no_hire')),
        overall_score NUMERIC(4,2) CHECK (overall_score BETWEEN 0 AND 100),
        feedback_summary TEXT,
        strengths TEXT,
        concerns TEXT,
        recommendation TEXT,
        submitted_by VARCHAR(100),
        submitted_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_rec_interview_code UNIQUE (organization_id, interview_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_int_org ON rec_interviews(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_int_app ON rec_interviews(organization_id, application_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_int_status ON rec_interviews(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_int_sched ON rec_interviews(organization_id, scheduled_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rec_offers (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        offer_code VARCHAR(40) NOT NULL,
        application_id UUID NOT NULL REFERENCES rec_job_applications(id) ON DELETE RESTRICT,
        candidate_id UUID NOT NULL REFERENCES rec_candidates(id) ON DELETE RESTRICT,
        requisition_id UUID NOT NULL REFERENCES rec_job_requisitions(id) ON DELETE RESTRICT,
        offer_type VARCHAR(30) NOT NULL DEFAULT 'regular'
          CHECK (offer_type IN ('regular','contract','internship')),
        status VARCHAR(30) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','sent','accepted','rejected','withdrawn')),
        position_title VARCHAR(200) NOT NULL,
        department VARCHAR(120),
        annual_ctc NUMERIC(15,2) NOT NULL CHECK (annual_ctc >= 0),
        annual_ctc_currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        variable_pay_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (variable_pay_pct BETWEEN 0 AND 100),
        joining_bonus NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (joining_bonus >= 0),
        proposed_start_date DATE NOT NULL,
        offer_letter_url VARCHAR(500),
        sent_at TIMESTAMPTZ,
        responded_at TIMESTAMPTZ,
        response_notes TEXT,
        approved_by VARCHAR(100),
        approved_at TIMESTAMPTZ,
        terms_and_conditions TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_rec_offer_code UNIQUE (organization_id, offer_code),
        CONSTRAINT uq_rec_one_offer_per_application UNIQUE (organization_id, application_id)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_off_org ON rec_offers(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_off_app ON rec_offers(organization_id, application_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rec_off_status ON rec_offers(organization_id, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS rec_offers`);
    await runner.query(`DROP TABLE IF EXISTS rec_interviews`);
    await runner.query(`DROP TABLE IF EXISTS rec_job_applications`);
    await runner.query(`DROP TABLE IF EXISTS rec_candidates`);
    await runner.query(`DROP TABLE IF EXISTS rec_job_requisitions`);
  }
}
