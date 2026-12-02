import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Master-data governance: quality rules, immutable assessment snapshots,
 * duplicate candidates and executed survivorship merges.
 */
export class DataGovernance20261203090000 implements MigrationInterface {
  name = 'DataGovernance20261203090000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS governance_quality_rules (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      domain varchar(40) NOT NULL,
      field_key varchar(120) NOT NULL,
      dimension varchar(20) NOT NULL,
      severity varchar(20) NOT NULL DEFAULT 'medium',
      weight integer NOT NULL DEFAULT 5,
      min_length integer NOT NULL DEFAULT 0,
      max_length integer NOT NULL DEFAULT 0,
      pattern text,
      description text NOT NULL DEFAULT '',
      is_active boolean NOT NULL DEFAULT true,
      version integer NOT NULL DEFAULT 1,
      created_by varchar(64),
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_governance_rule_dimension" CHECK (dimension IN ('completeness','validity','consistency','uniqueness')),
      CONSTRAINT "CHK_governance_rule_severity" CHECK (severity IN ('low','medium','high','critical')),
      CONSTRAINT "CHK_governance_rule_weight" CHECK (weight > 0 AND weight <= 100),
      CONSTRAINT "CHK_governance_rule_lengths" CHECK (min_length >= 0 AND max_length >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_governance_rule_domain_field" ON governance_quality_rules (organization_id, domain, field_key, dimension)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_governance_rule_org_domain" ON governance_quality_rules (organization_id, domain, is_active)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS governance_assessments (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      domain varchar(40) NOT NULL,
      score numeric(5,1) NOT NULL DEFAULT 0,
      grade varchar(2) NOT NULL DEFAULT 'F',
      records_evaluated integer NOT NULL DEFAULT 0,
      records_passed integer NOT NULL DEFAULT 0,
      total_issues integer NOT NULL DEFAULT 0,
      total_cost numeric(12,1) NOT NULL DEFAULT 0,
      dimension_scores jsonb,
      rule_results jsonb,
      created_by varchar(64),
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_governance_assessment_org_domain" ON governance_assessments (organization_id, domain, created_at)`,
    );
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_governance_assessment_org" ON governance_assessments (organization_id)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS governance_duplicate_candidates (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      domain varchar(40) NOT NULL,
      record_a_id varchar(64) NOT NULL,
      record_a_label varchar(500) NOT NULL DEFAULT '',
      record_b_id varchar(64) NOT NULL,
      record_b_label varchar(500) NOT NULL DEFAULT '',
      similarity_score numeric(5,4) NOT NULL DEFAULT 0,
      reasons jsonb,
      status varchar(20) NOT NULL DEFAULT 'open',
      resolved_at timestamp,
      resolved_by varchar(64),
      resolution_notes text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_governance_candidate_status" CHECK (status IN ('open','confirmed','dismissed','merged')),
      CONSTRAINT "CHK_governance_candidate_similarity" CHECK (similarity_score >= 0 AND similarity_score <= 1),
      CONSTRAINT "CHK_governance_candidate_records" CHECK (record_a_id <> record_b_id)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_governance_candidate_pair" ON governance_duplicate_candidates (organization_id, domain, record_a_id, record_b_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_governance_candidate_org_status" ON governance_duplicate_candidates (organization_id, status, domain)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS governance_merges (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      domain varchar(40) NOT NULL,
      primary_record_id varchar(64) NOT NULL,
      merged_record_id varchar(64) NOT NULL,
      precedence varchar(40) NOT NULL DEFAULT 'prefer_primary',
      fields_changed integer NOT NULL DEFAULT 0,
      changes jsonb,
      candidate_id varchar(64),
      notes text NOT NULL DEFAULT '',
      created_by varchar(64),
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_governance_merge_precedence" CHECK (precedence IN ('prefer_primary','prefer_secondary','richest')),
      CONSTRAINT "CHK_governance_merge_records" CHECK (primary_record_id <> merged_record_id),
      CONSTRAINT "CHK_governance_merge_changes" CHECK (fields_changed >= 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_governance_merge_org_domain" ON governance_merges (organization_id, domain, created_at)`,
    );
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_governance_merge_org" ON governance_merges (organization_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS governance_merges`);
    await runner.query(`DROP TABLE IF EXISTS governance_duplicate_candidates`);
    await runner.query(`DROP TABLE IF EXISTS governance_assessments`);
    await runner.query(`DROP TABLE IF EXISTS governance_quality_rules`);
  }
}