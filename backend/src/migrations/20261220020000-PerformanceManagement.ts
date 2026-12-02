import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Performance Management schema.
 *
 * Tables:
 *   pm_review_cycles         - performance review periods with weighting
 *   pm_goals                 - employee goals / OKRs linked to cycles
 *   pm_reviews               - self / manager / peer reviews with weighted scores
 *   pm_competencies          - competency definitions per org
 *   pm_competency_ratings    - per-employee competency ratings per cycle
 */
export class PerformanceManagement20261220020000 implements MigrationInterface {
  name = 'PerformanceManagement20261220020000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pm_review_cycles (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        cycle_code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        frequency VARCHAR(30) NOT NULL DEFAULT 'quarterly'
          CHECK (frequency IN ('quarterly','half_yearly','annual')),
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        self_review_deadline DATE,
        manager_review_deadline DATE,
        status VARCHAR(30) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','closed','archived')),
        goal_weight_pct NUMERIC(5,2) NOT NULL DEFAULT 50 CHECK (goal_weight_pct BETWEEN 0 AND 100),
        competency_weight_pct NUMERIC(5,2) NOT NULL DEFAULT 30 CHECK (competency_weight_pct BETWEEN 0 AND 100),
        values_weight_pct NUMERIC(5,2) NOT NULL DEFAULT 20 CHECK (values_weight_pct BETWEEN 0 AND 100),
        min_rating NUMERIC(3,1) NOT NULL DEFAULT 1 CHECK (min_rating BETWEEN 0 AND 5),
        max_rating NUMERIC(3,1) NOT NULL DEFAULT 5 CHECK (max_rating BETWEEN 0 AND 5),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_pm_cycle_code UNIQUE (organization_id, cycle_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_cycle_org ON pm_review_cycles(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_cycle_status ON pm_review_cycles(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pm_goals (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        goal_code VARCHAR(40) NOT NULL,
        employee_id VARCHAR(100) NOT NULL,
        employee_name VARCHAR(200) NOT NULL,
        cycle_id UUID NOT NULL REFERENCES pm_review_cycles(id) ON DELETE CASCADE,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        goal_type VARCHAR(30) NOT NULL DEFAULT 'individual'
          CHECK (goal_type IN ('individual','team','department','company')),
        parent_goal_id VARCHAR(100),
        status VARCHAR(30) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','achieved','not_achieved','paused','cancelled')),
        target_value NUMERIC(15,2),
        current_value NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (current_value >= 0),
        unit VARCHAR(40) NOT NULL DEFAULT 'number',
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        weight_pct NUMERIC(5,2) NOT NULL DEFAULT 100 CHECK (weight_pct BETWEEN 0 AND 100),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_pm_goal_code UNIQUE (organization_id, goal_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_goal_org ON pm_goals(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_goal_emp ON pm_goals(organization_id, employee_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_goal_cycle ON pm_goals(organization_id, cycle_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_goal_status ON pm_goals(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pm_reviews (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        review_code VARCHAR(40) NOT NULL,
        cycle_id UUID NOT NULL REFERENCES pm_review_cycles(id) ON DELETE CASCADE,
        employee_id VARCHAR(100) NOT NULL,
        employee_name VARCHAR(200) NOT NULL,
        reviewer_id VARCHAR(100) NOT NULL,
        reviewer_name VARCHAR(200) NOT NULL,
        review_type VARCHAR(30) NOT NULL DEFAULT 'self'
          CHECK (review_type IN ('self','manager','peer','subordinate')),
        status VARCHAR(30) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','submitted','finalized')),
        goal_score NUMERIC(4,2) NOT NULL DEFAULT 0 CHECK (goal_score BETWEEN 0 AND 5),
        competency_score NUMERIC(4,2) NOT NULL DEFAULT 0 CHECK (competency_score BETWEEN 0 AND 5),
        values_score NUMERIC(4,2) NOT NULL DEFAULT 0 CHECK (values_score BETWEEN 0 AND 5),
        overall_score NUMERIC(4,2) NOT NULL DEFAULT 0 CHECK (overall_score BETWEEN 0 AND 5),
        overall_rating NUMERIC(3,1) CHECK (overall_rating BETWEEN 0 AND 5),
        strengths TEXT,
        improvements TEXT,
        development_plan TEXT,
        comments TEXT,
        submitted_at TIMESTAMPTZ,
        finalized_at TIMESTAMPTZ,
        finalized_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_pm_review_code UNIQUE (organization_id, review_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_review_org ON pm_reviews(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_review_emp ON pm_reviews(organization_id, employee_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_review_cycle ON pm_reviews(organization_id, cycle_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_review_type ON pm_reviews(organization_id, review_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_review_status ON pm_reviews(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pm_competencies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        competency_code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        category VARCHAR(120) NOT NULL,
        description TEXT,
        default_level VARCHAR(30) NOT NULL DEFAULT 'intermediate'
          CHECK (default_level IN ('foundation','intermediate','advanced','expert')),
        is_core BOOLEAN NOT NULL DEFAULT FALSE,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_pm_competency_code UNIQUE (organization_id, competency_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_comp_org ON pm_competencies(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_comp_category ON pm_competencies(organization_id, category)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pm_competency_ratings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        employee_id VARCHAR(100) NOT NULL,
        cycle_id UUID NOT NULL REFERENCES pm_review_cycles(id) ON DELETE CASCADE,
        competency_id UUID NOT NULL REFERENCES pm_competencies(id) ON DELETE CASCADE,
        review_id VARCHAR(100),
        rating NUMERIC(3,1) NOT NULL CHECK (rating BETWEEN 0 AND 5),
        comments TEXT,
        evidence TEXT,
        assessed_by VARCHAR(100),
        assessed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_pm_comp_rating UNIQUE (organization_id, employee_id, cycle_id, competency_id)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_cr_org ON pm_competency_ratings(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_cr_emp ON pm_competency_ratings(organization_id, employee_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_cr_cycle ON pm_competency_ratings(organization_id, cycle_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pm_cr_comp ON pm_competency_ratings(organization_id, competency_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS pm_competency_ratings`);
    await runner.query(`DROP TABLE IF EXISTS pm_competencies`);
    await runner.query(`DROP TABLE IF EXISTS pm_reviews`);
    await runner.query(`DROP TABLE IF EXISTS pm_goals`);
    await runner.query(`DROP TABLE IF EXISTS pm_review_cycles`);
  }
}
