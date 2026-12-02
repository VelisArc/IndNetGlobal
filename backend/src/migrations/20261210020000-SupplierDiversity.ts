import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Supplier diversity programme: ownership profiles, certifications, spend
 * goals, tender participation requirements and assessment snapshots.
 * Additive only; the schema bootstrapper creates equivalent SQLite tables for
 * local development.
 */
export class SupplierDiversity20261210020000 implements MigrationInterface {
  name = 'SupplierDiversity20261210020000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS diversity_supplier_profiles (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        profile_code VARCHAR(40) NOT NULL,
        supplier_id UUID,
        supplier_name VARCHAR(240) NOT NULL,
        supplier_code VARCHAR(120) NOT NULL DEFAULT '',
        categories JSONB NOT NULL DEFAULT '[]'::jsonb,
        ownership_percentage NUMERIC(5,2) NOT NULL DEFAULT 0
          CHECK (ownership_percentage >= 0 AND ownership_percentage <= 100),
        country VARCHAR(120) NOT NULL DEFAULT '',
        state VARCHAR(120) NOT NULL DEFAULT '',
        region VARCHAR(120) NOT NULL DEFAULT '',
        verification_status VARCHAR(24) NOT NULL DEFAULT 'pending'
          CHECK (verification_status IN ('pending','verified','rejected','expired')),
        verified_by UUID,
        verified_at TIMESTAMPTZ,
        certification_expires_on DATE,
        evidence_reference TEXT NOT NULL DEFAULT '',
        diversity_score NUMERIC(5,2) NOT NULL DEFAULT 0
          CHECK (diversity_score >= 0 AND diversity_score <= 100),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','inactive','suspended')),
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_diversity_profile_supplier ON diversity_supplier_profiles(organization_id, supplier_id)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_diversity_profile_code ON diversity_supplier_profiles(organization_id, profile_code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_diversity_profile_org_status ON diversity_supplier_profiles(organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_diversity_profile_org_verification ON diversity_supplier_profiles(organization_id, verification_status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS diversity_certifications (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        profile_id UUID NOT NULL REFERENCES diversity_supplier_profiles(id) ON DELETE CASCADE,
        certification_type VARCHAR(60) NOT NULL,
        certificate_number VARCHAR(40) NOT NULL,
        issuing_body VARCHAR(200) NOT NULL DEFAULT '',
        issue_date DATE NOT NULL,
        expiry_date DATE NOT NULL,
        verification_status VARCHAR(24) NOT NULL DEFAULT 'pending'
          CHECK (verification_status IN ('pending','verified','rejected','expired')),
        verified_by UUID,
        verified_at TIMESTAMPTZ,
        document_url VARCHAR(500) NOT NULL DEFAULT '',
        scope VARCHAR(200) NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_diversity_cert_dates CHECK (expiry_date > issue_date)
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_diversity_cert_number ON diversity_certifications(organization_id, certificate_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_diversity_cert_expiry ON diversity_certifications(organization_id, verification_status, expiry_date)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS diversity_spend_goals (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        period_key VARCHAR(20) NOT NULL,
        period_type VARCHAR(16) NOT NULL DEFAULT 'annual'
          CHECK (period_type IN ('annual','quarterly','monthly')),
        category VARCHAR(120) NOT NULL DEFAULT 'all',
        target_percentage NUMERIC(5,2) NOT NULL DEFAULT 0
          CHECK (target_percentage >= 0 AND target_percentage <= 100),
        target_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        total_spend_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        diversity_spend_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        actual_percentage NUMERIC(5,2) NOT NULL DEFAULT 0,
        gap_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','achieved','at_risk','missed','closed')),
        owner_user_id UUID,
        calculated_at TIMESTAMPTZ,
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_diversity_goal_period ON diversity_spend_goals(organization_id, period_key, category)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_diversity_goal_org_status ON diversity_spend_goals(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS diversity_tender_requirements (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        requirement_name VARCHAR(200) NOT NULL,
        rfx_id UUID,
        min_participation_percentage NUMERIC(5,2) NOT NULL DEFAULT 0
          CHECK (min_participation_percentage >= 0 AND min_participation_percentage <= 100),
        target_award_percentage NUMERIC(5,2) NOT NULL DEFAULT 0
          CHECK (target_award_percentage >= 0 AND target_award_percentage <= 100),
        enforce_on_award BOOLEAN NOT NULL DEFAULT FALSE,
        invited_supplier_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        diverse_participant_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        diverse_awarded_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        participation_percentage NUMERIC(5,2) NOT NULL DEFAULT 0,
        award_percentage NUMERIC(5,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','waived','closed')),
        waiver_reason TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_diversity_tender_org_status ON diversity_tender_requirements(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_diversity_tender_rfx ON diversity_tender_requirements(organization_id, rfx_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS diversity_assessments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        profile_id UUID NOT NULL REFERENCES diversity_supplier_profiles(id) ON DELETE CASCADE,
        assessment_date DATE NOT NULL,
        overall_score NUMERIC(5,2) NOT NULL DEFAULT 0
          CHECK (overall_score >= 0 AND overall_score <= 100),
        score_band VARCHAR(20) NOT NULL DEFAULT 'developing'
          CHECK (score_band IN ('excellent','strong','developing','weak')),
        criteria_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
        strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
        gaps JSONB NOT NULL DEFAULT '[]'::jsonb,
        recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,
        assessor_user_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_diversity_assessment_org_profile ON diversity_assessments(organization_id, profile_id, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS diversity_program_configs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        program_name VARCHAR(160) NOT NULL DEFAULT 'Supplier Diversity Programme',
        enabled BOOLEAN NOT NULL DEFAULT TRUE,
        fiscal_year_start_month INTEGER NOT NULL DEFAULT 4
          CHECK (fiscal_year_start_month >= 1 AND fiscal_year_start_month <= 12),
        certification_expiry_warning_days INTEGER NOT NULL DEFAULT 90
          CHECK (certification_expiry_warning_days >= 1 AND certification_expiry_warning_days <= 730),
        goal_alert_threshold_pct NUMERIC(5,2) NOT NULL DEFAULT 80
          CHECK (goal_alert_threshold_pct >= 1 AND goal_alert_threshold_pct <= 100),
        categories JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_diversity_program_org ON diversity_program_configs(organization_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS diversity_assessments`);
    await runner.query(`DROP TABLE IF EXISTS diversity_tender_requirements`);
    await runner.query(`DROP TABLE IF EXISTS diversity_spend_goals`);
    await runner.query(`DROP TABLE IF EXISTS diversity_certifications`);
    await runner.query(`DROP TABLE IF EXISTS diversity_program_configs`);
    await runner.query(`DROP TABLE IF EXISTS diversity_supplier_profiles`);
  }
}
