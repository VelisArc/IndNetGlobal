import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Master Data Governance.
 *
 * Creates the governance ledger: quality rules, immutable quality
 * assessments, duplicate candidates, golden records and the merge execution
 * trail.
 */
export class DataGovernance20261130240000 implements MigrationInterface {
  name = 'DataGovernance20261130240000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS dg_quality_rules (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      domain varchar(20) NOT NULL,
      field_key varchar(60) NOT NULL,
      dimension varchar(20) NOT NULL,
      severity varchar(20) NOT NULL DEFAULT 'medium',
      weight integer NOT NULL DEFAULT 5,
      min_length integer NOT NULL DEFAULT 0,
      max_length integer NOT NULL DEFAULT 0,
      pattern varchar(300) NOT NULL DEFAULT '',
      enforce_unique boolean NOT NULL DEFAULT false,
      source varchar(20) NOT NULL DEFAULT 'custom',
      is_active boolean NOT NULL DEFAULT true,
      description text NOT NULL DEFAULT '',
      created_by uuid,
      updated_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_dg_rule_domain" CHECK (domain IN ('supplier','product','contact')),
      CONSTRAINT "CHK_dg_rule_dimension" CHECK (dimension IN ('completeness','validity','consistency','uniqueness')),
      CONSTRAINT "CHK_dg_rule_severity" CHECK (severity IN ('low','medium','high','critical')),
      CONSTRAINT "CHK_dg_rule_source" CHECK (source IN ('system','custom'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_dg_rule_field" ON dg_quality_rules (organization_id, domain, field_key)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_dg_rule_domain_active" ON dg_quality_rules (organization_id, domain, is_active)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS dg_assessments (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      domain varchar(20) NOT NULL,
      score numeric(5,2) NOT NULL DEFAULT 0,
      grade varchar(2) NOT NULL DEFAULT 'D',
      records_evaluated integer NOT NULL DEFAULT 0,
      records_passed integer NOT NULL DEFAULT 0,
      records_failed integer NOT NULL DEFAULT 0,
      total_issues integer NOT NULL DEFAULT 0,
      total_cost integer NOT NULL DEFAULT 0,
      dimensions text NOT NULL DEFAULT '{}',
      fields text NOT NULL DEFAULT '[]',
      issues text NOT NULL DEFAULT '[]',
      summary varchar(300) NOT NULL DEFAULT '',
      assessed_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_dg_assessment_score" CHECK (score >= 0 AND score <= 100),
      CONSTRAINT "CHK_dg_assessment_domain" CHECK (domain IN ('supplier','product','contact'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_dg_assessment_org_domain" ON dg_assessments (organization_id, domain, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS dg_duplicate_candidates (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      domain varchar(20) NOT NULL,
      record_a_id uuid NOT NULL,
      record_b_id uuid NOT NULL,
      record_a_label varchar(300) NOT NULL DEFAULT '',
      record_b_label varchar(300) NOT NULL DEFAULT '',
      similarity_score numeric(5,4) NOT NULL DEFAULT 0,
      reasons text NOT NULL DEFAULT '[]',
      blocking_key varchar(120) NOT NULL DEFAULT '',
      status varchar(20) NOT NULL DEFAULT 'open',
      notes text NOT NULL DEFAULT '',
      detected_by uuid,
      reviewed_by uuid,
      reviewed_at timestamp,
      detected_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_dg_candidate_status" CHECK (status IN ('open','confirmed','dismissed','merged')),
      CONSTRAINT "CHK_dg_candidate_similarity" CHECK (similarity_score >= 0 AND similarity_score <= 1),
      CONSTRAINT "CHK_dg_candidate_domain" CHECK (domain IN ('supplier','product','contact')),
      CONSTRAINT "CHK_dg_candidate_distinct" CHECK (record_a_id <> record_b_id)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_dg_candidate_pair" ON dg_duplicate_candidates (organization_id, domain, record_a_id, record_b_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_dg_candidate_status" ON dg_duplicate_candidates (organization_id, status, detected_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS dg_golden_records (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      domain varchar(20) NOT NULL,
      canonical_record_id uuid NOT NULL,
      natural_key varchar(200) NOT NULL,
      canonical_label varchar(300) NOT NULL DEFAULT '',
      record_ids text NOT NULL DEFAULT '[]',
      merged_count integer NOT NULL DEFAULT 0,
      quality_score numeric(5,2) NOT NULL DEFAULT 0,
      updated_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_dg_golden_domain" CHECK (domain IN ('supplier','product','contact'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_dg_golden_natural_key" ON dg_golden_records (organization_id, domain, natural_key)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_dg_golden_domain" ON dg_golden_records (organization_id, domain, quality_score)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS dg_merge_executions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      domain varchar(20) NOT NULL,
      primary_record_id uuid NOT NULL,
      merged_record_id uuid NOT NULL,
      survivorship text NOT NULL DEFAULT '{}',
      fields_changed integer NOT NULL DEFAULT 0,
      notes text NOT NULL DEFAULT '',
      executed_by uuid,
      executed_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_dg_merge_domain" CHECK (domain IN ('supplier','product','contact')),
      CONSTRAINT "CHK_dg_merge_distinct" CHECK (primary_record_id <> merged_record_id)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_dg_merge_org_domain" ON dg_merge_executions (organization_id, domain, executed_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS dg_merge_executions');
    await runner.query('DROP TABLE IF EXISTS dg_golden_records');
    await runner.query('DROP TABLE IF EXISTS dg_duplicate_candidates');
    await runner.query('DROP TABLE IF EXISTS dg_assessments');
    await runner.query('DROP TABLE IF EXISTS dg_quality_rules');
  }
}
