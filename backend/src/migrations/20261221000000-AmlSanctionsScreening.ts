import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * AML & Sanctions Screening.
 *
 * Tables:
 *   aml_customers          - customer due diligence and risk rating
 *   aml_sanctions_entries  - watch/sanctions list entries
 *   aml_screening_cases    - screening runs of a subject against the list
 *   aml_screening_hits     - individual name matches per case
 *   aml_sar_reports        - suspicious activity reports
 */
export class AmlSanctionsScreening20261221000000 implements MigrationInterface {
  name = 'AmlSanctionsScreening20261221000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS aml_customers (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        customer_ref VARCHAR(60) NOT NULL,
        legal_name VARCHAR(300) NOT NULL,
        country VARCHAR(80) NOT NULL DEFAULT 'Unknown',
        customer_type VARCHAR(40) NOT NULL DEFAULT 'business',
        country_risk INTEGER NOT NULL DEFAULT 0 CHECK (country_risk BETWEEN 0 AND 100),
        product_risk INTEGER NOT NULL DEFAULT 0 CHECK (product_risk BETWEEN 0 AND 100),
        volume_risk INTEGER NOT NULL DEFAULT 0 CHECK (volume_risk BETWEEN 0 AND 100),
        pep BOOLEAN NOT NULL DEFAULT FALSE,
        adverse_media BOOLEAN NOT NULL DEFAULT FALSE,
        risk_score NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (risk_score >= 0),
        risk_rating VARCHAR(20) NOT NULL DEFAULT 'low'
          CHECK (risk_rating IN ('low','medium','high','prohibited')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_aml_customer_ref UNIQUE (organization_id, customer_ref)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_aml_customer_org ON aml_customers(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_aml_customer_rating ON aml_customers(organization_id, risk_rating)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS aml_sanctions_entries (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        list_name VARCHAR(120) NOT NULL,
        entity_name VARCHAR(300) NOT NULL,
        entity_type VARCHAR(40) NOT NULL DEFAULT 'entity',
        country VARCHAR(80) NOT NULL DEFAULT 'Unknown',
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_aml_entry_org ON aml_sanctions_entries(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_aml_entry_active ON aml_sanctions_entries(organization_id, active)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS aml_screening_cases (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        customer_id UUID,
        subject_name VARCHAR(300) NOT NULL,
        country VARCHAR(80) NOT NULL DEFAULT 'Unknown',
        status VARCHAR(20) NOT NULL DEFAULT 'clear'
          CHECK (status IN ('clear','potential','confirmed')),
        top_score NUMERIC(6,4) NOT NULL DEFAULT 0 CHECK (top_score >= 0),
        hits_count INTEGER NOT NULL DEFAULT 0 CHECK (hits_count >= 0),
        screened_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_aml_case_org ON aml_screening_cases(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_aml_case_status ON aml_screening_cases(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS aml_screening_hits (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        case_id UUID NOT NULL REFERENCES aml_screening_cases(id) ON DELETE CASCADE,
        list_entry_id UUID,
        matched_name VARCHAR(300) NOT NULL,
        match_score NUMERIC(6,4) NOT NULL DEFAULT 0 CHECK (match_score >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'potential'
          CHECK (status IN ('clear','potential','confirmed')),
        disposition VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (disposition IN ('open','escalated','cleared','false_positive')),
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_aml_hit_org ON aml_screening_hits(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_aml_hit_case ON aml_screening_hits(organization_id, case_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_aml_hit_disposition ON aml_screening_hits(organization_id, disposition)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS aml_sar_reports (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        reference VARCHAR(40) NOT NULL,
        customer_id UUID,
        case_id UUID,
        amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        reason TEXT NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','filed','dismissed')),
        filed_at TIMESTAMPTZ,
        filed_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_aml_sar_reference UNIQUE (organization_id, reference)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_aml_sar_org ON aml_sar_reports(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_aml_sar_status ON aml_sar_reports(organization_id, status)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS aml_sar_reports`);
    await runner.query(`DROP TABLE IF EXISTS aml_screening_hits`);
    await runner.query(`DROP TABLE IF EXISTS aml_screening_cases`);
    await runner.query(`DROP TABLE IF EXISTS aml_sanctions_entries`);
    await runner.query(`DROP TABLE IF EXISTS aml_customers`);
  }
}