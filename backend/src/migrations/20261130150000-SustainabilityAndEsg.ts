import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sustainability & ESG: carbon accounting ledger, supplier ESG assessments with
 * certifications, and reduction targets against a baseline period.
 */
export class SustainabilityAndEsg20261130150000 implements MigrationInterface {
  name = 'SustainabilityAndEsg20261130150000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS esg_emission_records (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      record_number varchar(80) NOT NULL,
      scope varchar(16) NOT NULL DEFAULT 'scope1',
      activity_type varchar(40) NOT NULL DEFAULT 'freight',
      mode varchar(24) NOT NULL DEFAULT 'other',
      activity_value numeric(16,4) NOT NULL DEFAULT 0,
      activity_unit varchar(16) NOT NULL DEFAULT 'tonne_km',
      emission_factor numeric(14,6) NOT NULL DEFAULT 0,
      factor_unit varchar(60),
      emissions_kgco2e numeric(16,4) NOT NULL DEFAULT 0,
      data_quality varchar(16) NOT NULL DEFAULT 'calculated',
      notes text,
      recorded_at timestamp,
      version integer NOT NULL DEFAULT 1,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_esg_emission_scope" CHECK (scope IN ('scope1','scope2','scope3')),
      CONSTRAINT "CHK_esg_emission_activity" CHECK (activity_type IN ('freight','electricity','fuel','material','business_travel','waste')),
      CONSTRAINT "CHK_esg_emission_mode" CHECK (mode IN ('road','rail','air','sea','electricity','other')),
      CONSTRAINT "CHK_esg_emission_unit" CHECK (activity_unit IN ('kg_km','tonne_km','kwh','litre','tonne','pcs')),
      CONSTRAINT "CHK_esg_emission_quality" CHECK (data_quality IN ('measured','calculated','estimated')),
      CONSTRAINT "CHK_esg_emission_value" CHECK (activity_value >= 0),
      CONSTRAINT "CHK_esg_emission_factor" CHECK (emission_factor >= 0),
      CONSTRAINT "CHK_esg_emission_emissions" CHECK (emissions_kgco2e >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_esg_emission_record_number" ON esg_emission_records (organization_id, record_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_esg_emission_recordings" ON esg_emission_records (organization_id, recorded_at DESC)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS esg_supplier_assessments (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      supplier_name varchar(300) NOT NULL,
      supplier_gstin varchar(15),
      assessment_date date NOT NULL,
      period varchar(8),
      environment_score numeric(8,2) NOT NULL DEFAULT 0,
      social_score numeric(8,2) NOT NULL DEFAULT 0,
      governance_score numeric(8,2) NOT NULL DEFAULT 0,
      overall_score numeric(8,2) NOT NULL DEFAULT 0,
      status varchar(16) NOT NULL DEFAULT 'draft',
      certifications text NOT NULL DEFAULT '[]',
      carbon_intensity numeric(12,4),
      renewable_energy_pct numeric(5,2) NOT NULL DEFAULT 0,
      waste_recycled_pct numeric(5,2) NOT NULL DEFAULT 0,
      assessor varchar(160),
      notes text,
      version integer NOT NULL DEFAULT 1,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_esg_assessment_status" CHECK (status IN ('draft','approved')),
      CONSTRAINT "CHK_esg_assessment_env" CHECK (environment_score >= 0 AND environment_score <= 100),
      CONSTRAINT "CHK_esg_assessment_social" CHECK (social_score >= 0 AND social_score <= 100),
      CONSTRAINT "CHK_esg_assessment_gov" CHECK (governance_score >= 0 AND governance_score <= 100),
      CONSTRAINT "CHK_esg_assessment_overall" CHECK (overall_score >= 0 AND overall_score <= 100),
      CONSTRAINT "CHK_esg_assessment_renewable" CHECK (renewable_energy_pct >= 0 AND renewable_energy_pct <= 100),
      CONSTRAINT "CHK_esg_assessment_waste" CHECK (waste_recycled_pct >= 0 AND waste_recycled_pct <= 100)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_esg_assessment_org_status" ON esg_supplier_assessments (organization_id, status, assessment_date DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_esg_assessment_org_supplier" ON esg_supplier_assessments (organization_id, supplier_name)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS esg_targets (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      title varchar(300) NOT NULL,
      target_type varchar(32) NOT NULL DEFAULT 'emissions_reduction',
      baseline_value numeric(16,4) NOT NULL DEFAULT 0,
      baseline_period varchar(8) NOT NULL,
      target_value numeric(16,4) NOT NULL DEFAULT 0,
      target_period varchar(8) NOT NULL,
      unit varchar(40) NOT NULL,
      status varchar(16) NOT NULL DEFAULT 'on_track',
      progress_pct numeric(6,2) NOT NULL DEFAULT 0,
      owner varchar(160),
      notes text,
      version integer NOT NULL DEFAULT 1,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_esg_target_type" CHECK (target_type IN ('emissions_reduction','renewable_energy','waste_reduction','supplier_coverage')),
      CONSTRAINT "CHK_esg_target_status" CHECK (status IN ('on_track','at_risk','off_track','achieved')),
      CONSTRAINT "CHK_esg_target_baseline" CHECK (baseline_value >= 0),
      CONSTRAINT "CHK_esg_target_value" CHECK (target_value >= 0),
      CONSTRAINT "CHK_esg_target_progress" CHECK (progress_pct >= 0 AND progress_pct <= 100)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_esg_target_org_period" ON esg_targets (organization_id, target_period)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS esg_targets');
    await runner.query('DROP TABLE IF EXISTS esg_supplier_assessments');
    await runner.query('DROP TABLE IF EXISTS esg_emission_records');
  }
}