import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Advanced Contract Intelligence: AI contract analyses, extracted clauses and
 * obligations, generative contract jobs, semantic comparisons and a governed
 * clause library. Additive-only; SQLite relies on entity synchronize.
 */
export class AdvancedContractIntelligence20261219010000 implements MigrationInterface {
  name = 'AdvancedContractIntelligence20261219010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS contract_analyses (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        contract_id uuid NOT NULL,
        contract_title varchar(500),
        status varchar(30) NOT NULL DEFAULT 'pending',
        overall_risk_score numeric(5,2),
        overall_risk_level varchar(20),
        risk_summary jsonb,
        key_terms jsonb,
        insights jsonb,
        clause_count integer NOT NULL DEFAULT 0,
        obligation_count integer NOT NULL DEFAULT 0,
        model_version varchar(50),
        confidence_score numeric(5,2),
        error_message text,
        completed_at timestamptz,
        requested_by_id uuid,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_contract_analysis_org_contract ON contract_analyses (organization_id, contract_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_contract_analysis_org_status ON contract_analyses (organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS contract_clauses (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        analysis_id uuid NOT NULL,
        contract_id uuid,
        clause_type varchar(60) NOT NULL,
        heading varchar(500),
        text text NOT NULL DEFAULT '',
        risk_level varchar(20) NOT NULL DEFAULT 'none',
        risk_score numeric(5,2) NOT NULL DEFAULT 0,
        risk_explanation text,
        standard_clause text,
        deviation text,
        extracted_terms jsonb,
        position integer,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_contract_clause_org_analysis ON contract_clauses (organization_id, analysis_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_contract_clause_org_type_risk ON contract_clauses (organization_id, clause_type, risk_level)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS contract_obligations (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        contract_id uuid NOT NULL,
        analysis_id uuid,
        title varchar(500) NOT NULL,
        description text NOT NULL DEFAULT '',
        obligor_party varchar(100),
        obligee_party varchar(100),
        category varchar(60),
        due_date date,
        status varchar(20) NOT NULL DEFAULT 'pending',
        priority varchar(20) NOT NULL DEFAULT 'medium',
        financial_impact numeric(18,2),
        currency varchar(10),
        recurring boolean NOT NULL DEFAULT false,
        recurrence_pattern varchar(50),
        assigned_to_id uuid,
        completed_at timestamptz,
        completion_notes text,
        evidence jsonb,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_contract_obligation_org_contract ON contract_obligations (organization_id, contract_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_contract_obligation_org_status_due ON contract_obligations (organization_id, status, due_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS contract_generation_jobs (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        title varchar(200) NOT NULL,
        requirements text NOT NULL DEFAULT '',
        template_type varchar(100),
        variables jsonb,
        selected_clauses jsonb,
        status varchar(20) NOT NULL DEFAULT 'draft',
        generated_content text,
        result_contract_id varchar(500),
        reviewed_by_id uuid,
        reviewed_at timestamptz,
        review_notes text,
        model_version varchar(50),
        error_message text,
        created_by_id uuid NOT NULL,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_contract_generation_org_status ON contract_generation_jobs (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_contract_generation_org_created ON contract_generation_jobs (organization_id, created_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS contract_comparisons (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        contract_id uuid NOT NULL,
        title varchar(500) NOT NULL,
        original_content text NOT NULL DEFAULT '',
        revised_content text NOT NULL DEFAULT '',
        status varchar(20) NOT NULL DEFAULT 'pending',
        semantic_diff jsonb,
        risk_changes jsonb,
        summary text,
        created_by_id uuid NOT NULL,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_contract_comparison_org_contract ON contract_comparisons (organization_id, contract_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_contract_comparison_org_status ON contract_comparisons (organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS clause_library (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(200) NOT NULL,
        clause_type varchar(60) NOT NULL,
        content text NOT NULL DEFAULT '',
        risk_level varchar(20) NOT NULL DEFAULT 'none',
        jurisdiction varchar(100),
        variables jsonb,
        status varchar(20) NOT NULL DEFAULT 'draft',
        version integer NOT NULL DEFAULT 1,
        is_active boolean NOT NULL DEFAULT true,
        usage_count integer NOT NULL DEFAULT 0,
        created_by_id uuid NOT NULL,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_clause_library_org_type_active ON clause_library (organization_id, clause_type, is_active)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS clause_library`);
    await runner.query(`DROP TABLE IF EXISTS contract_comparisons`);
    await runner.query(`DROP TABLE IF EXISTS contract_generation_jobs`);
    await runner.query(`DROP TABLE IF EXISTS contract_obligations`);
    await runner.query(`DROP TABLE IF EXISTS contract_clauses`);
    await runner.query(`DROP TABLE IF EXISTS contract_analyses`);
  }
}