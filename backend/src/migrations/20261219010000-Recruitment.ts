import { MigrationInterface, QueryRunner } from 'typeorm';

export class RecruitmentSchema20261219010000 implements MigrationInterface {
  name = 'RecruitmentSchema20261219010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE recruitment_job_status AS ENUM ('draft', 'open', 'paused', 'closed', 'filled');
    `);
    await queryRunner.query(`
      CREATE TYPE recruitment_job_type AS ENUM ('full_time', 'part_time', 'contract', 'internship', 'freelance');
    `);
    await queryRunner.query(`
      CREATE TYPE recruitment_candidate_status AS ENUM ('applied', 'screening', 'interviewing', 'offer', 'hired', 'rejected', 'withdrawn');
    `);
    await queryRunner.query(`
      CREATE TYPE recruitment_application_status AS ENUM ('submitted', 'under_review', 'shortlisted', 'interviewing', 'offered', 'hired', 'rejected');
    `);
    await queryRunner.query(`
      CREATE TYPE recruitment_interview_stage AS ENUM ('phone_screen', 'technical', 'manager', 'final', 'offer_discussion');
    `);
    await queryRunner.query(`
      CREATE TYPE recruitment_interview_outcome AS ENUM ('pass', 'fail', 'hold', 'pending');
    `);

    await queryRunner.query(`
      CREATE TABLE recruitment_jobs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        job_number VARCHAR(40) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        requirements TEXT,
        responsibilities TEXT,
        job_type recruitment_job_type NOT NULL DEFAULT 'full_time',
        employment_type VARCHAR(40),
        department VARCHAR(100),
        location VARCHAR(200),
        remote_policy VARCHAR(40),
        salary_min DECIMAL(12,2),
        salary_max DECIMAL(12,2),
        currency_code VARCHAR(8) NOT NULL DEFAULT 'INR',
        status recruitment_job_status NOT NULL DEFAULT 'draft',
        hiring_manager_id VARCHAR(100),
        recruiter_id VARCHAR(100),
        openings_count INTEGER NOT NULL DEFAULT 1,
        openings_filled INTEGER NOT NULL DEFAULT 0,
        open_date DATE,
        close_date DATE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT recruitment_jobs_org_number_unique UNIQUE (organization_id, job_number)
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_recruitment_jobs_org ON recruitment_jobs(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_recruitment_jobs_org_status ON recruitment_jobs(organization_id, status);`);

    await queryRunner.query(`
      CREATE TABLE recruitment_candidates (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        full_name VARCHAR(200) NOT NULL,
        email VARCHAR(320) NOT NULL,
        phone VARCHAR(50),
        headline TEXT,
        summary TEXT,
        resume_url TEXT,
        linkedin_url TEXT,
        current_employer VARCHAR(200),
        current_title VARCHAR(200),
        years_experience DECIMAL(4,1) NOT NULL DEFAULT 0,
        notice_period_days INTEGER NOT NULL DEFAULT 0,
        expected_ctc DECIMAL(12,2),
        current_ctc DECIMAL(12,2),
        currency_code VARCHAR(8) NOT NULL DEFAULT 'INR',
        status recruitment_candidate_status NOT NULL DEFAULT 'applied',
        skills TEXT[] NOT NULL DEFAULT '{}',
        source VARCHAR(80),
        referred_by VARCHAR(200),
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_recruitment_candidates_org ON recruitment_candidates(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_recruitment_candidates_org_email ON recruitment_candidates(organization_id, email);`);
    await queryRunner.query(`CREATE INDEX idx_recruitment_candidates_org_status ON recruitment_candidates(organization_id, status);`);

    await queryRunner.query(`
      CREATE TABLE recruitment_applications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        application_number VARCHAR(40) NOT NULL,
        job_id UUID NOT NULL,
        candidate_id UUID NOT NULL,
        status recruitment_application_status NOT NULL DEFAULT 'submitted',
        cover_letter TEXT,
        resume_url TEXT,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        screened_at TIMESTAMPTZ,
        screened_by VARCHAR(100),
        screening_notes TEXT,
        match_score DECIMAL(5,2),
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT recruitment_applications_org_number_unique UNIQUE (organization_id, application_number),
        CONSTRAINT recruitment_applications_one_per_job_candidate UNIQUE (organization_id, job_id, candidate_id)
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_recruitment_applications_org ON recruitment_applications(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_recruitment_applications_org_job ON recruitment_applications(organization_id, job_id);`);
    await queryRunner.query(`CREATE INDEX idx_recruitment_applications_org_candidate ON recruitment_applications(organization_id, candidate_id);`);
    await queryRunner.query(`CREATE INDEX idx_recruitment_applications_org_status ON recruitment_applications(organization_id, status);`);

    await queryRunner.query(`
      CREATE TABLE recruitment_interviews (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        application_id UUID NOT NULL,
        candidate_id UUID NOT NULL,
        job_id UUID NOT NULL,
        stage recruitment_interview_stage NOT NULL,
        scheduled_at TIMESTAMPTZ NOT NULL,
        duration_minutes INTEGER NOT NULL DEFAULT 30,
        interviewer_id VARCHAR(100) NOT NULL,
        interviewer_name VARCHAR(200) NOT NULL,
        location VARCHAR(200),
        meeting_url VARCHAR(500),
        agenda TEXT,
        outcome recruitment_interview_outcome,
        feedback TEXT,
        recommendation VARCHAR(40),
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_recruitment_interviews_org ON recruitment_interviews(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_recruitment_interviews_org_application ON recruitment_interviews(organization_id, application_id);`);
    await queryRunner.query(`CREATE INDEX idx_recruitment_interviews_org_stage ON recruitment_interviews(organization_id, stage);`);

    await queryRunner.query(`
      CREATE TABLE recruitment_offers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        offer_number VARCHAR(40) NOT NULL,
        application_id UUID NOT NULL,
        candidate_id UUID NOT NULL,
        job_id UUID NOT NULL,
        offered_ctc DECIMAL(12,2) NOT NULL,
        currency_code VARCHAR(8) NOT NULL DEFAULT 'INR',
        variable_pay DECIMAL(12,2) NOT NULL DEFAULT 0,
        signing_bonus DECIMAL(12,2) NOT NULL DEFAULT 0,
        start_date DATE NOT NULL,
        offer_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        expiry_date DATE NOT NULL,
        status VARCHAR(40) NOT NULL DEFAULT 'draft',
        terms TEXT,
        extended_by VARCHAR(100),
        responded_at TIMESTAMPTZ,
        response_note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT recruitment_offers_org_number_unique UNIQUE (organization_id, offer_number),
        CONSTRAINT recruitment_offers_one_per_application UNIQUE (application_id)
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_recruitment_offers_org ON recruitment_offers(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_recruitment_offers_org_application ON recruitment_offers(organization_id, application_id);`);
    await queryRunner.query(`CREATE INDEX idx_recruitment_offers_org_status ON recruitment_offers(organization_id, status);`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS recruitment_offers;`);
    await queryRunner.query(`DROP TABLE IF EXISTS recruitment_interviews;`);
    await queryRunner.query(`DROP TABLE IF EXISTS recruitment_applications;`);
    await queryRunner.query(`DROP TABLE IF EXISTS recruitment_candidates;`);
    await queryRunner.query(`DROP TABLE IF EXISTS recruitment_jobs;`);
    await queryRunner.query(`DROP TYPE IF EXISTS recruitment_interview_outcome;`);
    await queryRunner.query(`DROP TYPE IF EXISTS recruitment_interview_stage;`);
    await queryRunner.query(`DROP TYPE IF EXISTS recruitment_application_status;`);
    await queryRunner.query(`DROP TYPE IF EXISTS recruitment_candidate_status;`);
    await queryRunner.query(`DROP TYPE IF EXISTS recruitment_job_type;`);
    await queryRunner.query(`DROP TYPE IF EXISTS recruitment_job_status;`);
  }
}
