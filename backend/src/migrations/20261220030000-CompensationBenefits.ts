import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Compensation & Benefits schema.
 *
 * Tables:
 *   cb_pay_grades             - salary bands / grades per org
 *   cb_compensation_plans     - bonus/incentive plans with pools
 *   cb_benefits               - benefit definitions (insurance, PF, etc.)
 *   cb_benefit_enrollments    - per-employee benefit enrollments
 *   cb_open_enrollments       - annual open enrollment windows
 *   cb_bonus_awards           - bonus awards with approval lifecycle
 */
export class CompensationBenefits20261220030000 implements MigrationInterface {
  name = 'CompensationBenefits20261220030000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cb_pay_grades (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        grade_code VARCHAR(40) NOT NULL,
        title VARCHAR(200) NOT NULL,
        department VARCHAR(120),
        min_salary NUMERIC(15,2) NOT NULL CHECK (min_salary >= 0),
        mid_salary NUMERIC(15,2) NOT NULL CHECK (mid_salary >= 0),
        max_salary NUMERIC(15,2) NOT NULL CHECK (max_salary >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        pay_frequency VARCHAR(30) NOT NULL DEFAULT 'monthly',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cb_paygrade_code UNIQUE (organization_id, grade_code),
        CONSTRAINT ck_cb_paygrade_order CHECK (min_salary <= mid_salary AND mid_salary <= max_salary)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_pg_org ON cb_pay_grades(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_pg_active ON cb_pay_grades(organization_id, is_active)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cb_compensation_plans (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        plan_code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        plan_type VARCHAR(40) NOT NULL
          CHECK (plan_type IN ('performance_bonus','signing_bonus','retention_bonus','referral_bonus','profit_sharing')),
        status VARCHAR(30) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','closed','archived')),
        applies_to VARCHAR(100),
        start_date DATE NOT NULL,
        end_date DATE,
        pool_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (pool_amount >= 0),
        pool_currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        distribution_rule TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cb_plan_code UNIQUE (organization_id, plan_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_plan_org ON cb_compensation_plans(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_plan_status ON cb_compensation_plans(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cb_benefits (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        benefit_code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        benefit_type VARCHAR(40) NOT NULL
          CHECK (benefit_type IN ('health_insurance','life_insurance','dental','vision','provident_fund','gratuity','meal_allowance','transport_allowance','other')),
        contribution_model VARCHAR(30) NOT NULL DEFAULT 'employer_paid'
          CHECK (contribution_model IN ('employer_paid','employee_paid','shared')),
        employer_share_pct NUMERIC(5,2) NOT NULL DEFAULT 100 CHECK (employer_share_pct BETWEEN 0 AND 100),
        employee_share_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (employee_share_pct BETWEEN 0 AND 100),
        annual_cost NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (annual_cost >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        eligibility_rule TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cb_benefit_code UNIQUE (organization_id, benefit_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_benefit_org ON cb_benefits(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_benefit_type ON cb_benefits(organization_id, benefit_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_benefit_active ON cb_benefits(organization_id, is_active)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cb_benefit_enrollments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        enrollment_code VARCHAR(40) NOT NULL,
        employee_id VARCHAR(100) NOT NULL,
        employee_name VARCHAR(200) NOT NULL,
        benefit_id UUID NOT NULL REFERENCES cb_benefits(id) ON DELETE CASCADE,
        status VARCHAR(30) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','opted_out','suspended','terminated')),
        enrolled_at DATE NOT NULL,
        effective_from DATE NOT NULL,
        effective_to DATE,
        employer_contribution NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (employer_contribution >= 0),
        employee_contribution NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (employee_contribution >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cb_enrollment_code UNIQUE (organization_id, enrollment_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_enroll_org ON cb_benefit_enrollments(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_enroll_emp ON cb_benefit_enrollments(organization_id, employee_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_enroll_benefit ON cb_benefit_enrollments(organization_id, benefit_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_enroll_status ON cb_benefit_enrollments(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cb_open_enrollments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        window_code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        plan_year VARCHAR(10) NOT NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','open','closed')),
        starts_at DATE NOT NULL,
        ends_at DATE NOT NULL,
        auto_enroll_defaults BOOLEAN NOT NULL DEFAULT FALSE,
        instructions TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cb_window_code UNIQUE (organization_id, window_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_window_org ON cb_open_enrollments(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_window_status ON cb_open_enrollments(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cb_bonus_awards (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        award_code VARCHAR(40) NOT NULL,
        employee_id VARCHAR(100) NOT NULL,
        employee_name VARCHAR(200) NOT NULL,
        plan_id UUID NOT NULL REFERENCES cb_compensation_plans(id) ON DELETE CASCADE,
        amount NUMERIC(15,2) NOT NULL CHECK (amount >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        reason VARCHAR(300) NOT NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'proposed'
          CHECK (status IN ('proposed','approved','paid','rejected')),
        award_date DATE NOT NULL,
        paid_date DATE,
        approved_by VARCHAR(100),
        approved_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cb_award_code UNIQUE (organization_id, award_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_award_org ON cb_bonus_awards(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_award_emp ON cb_bonus_awards(organization_id, employee_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_award_plan ON cb_bonus_awards(organization_id, plan_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cb_award_status ON cb_bonus_awards(organization_id, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS cb_bonus_awards`);
    await runner.query(`DROP TABLE IF EXISTS cb_open_enrollments`);
    await runner.query(`DROP TABLE IF EXISTS cb_benefit_enrollments`);
    await runner.query(`DROP TABLE IF EXISTS cb_benefits`);
    await runner.query(`DROP TABLE IF EXISTS cb_compensation_plans`);
    await runner.query(`DROP TABLE IF EXISTS cb_pay_grades`);
  }
}
