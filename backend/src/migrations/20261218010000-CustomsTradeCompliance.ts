import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Customs & Cross-Border Trade Compliance.
 *
 * Tables:
 *   customs_hs_classifications    - governed HS codes and duty rates
 *   customs_declarations          - import/export declarations and holds
 *   customs_duty_assessments      - valuation and duty/tax calculation results
 *   customs_screenings            - restricted-party screening outcomes
 *   customs_origin_certificates   - certificates of origin
 *   customs_events                - append-only declaration timeline
 */
export class CustomsTradeCompliance20261218010000 implements MigrationInterface {
  name = 'CustomsTradeCompliance20261218010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS customs_hs_classifications (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        hs_code VARCHAR(20) NOT NULL,
        description TEXT NOT NULL,
        category VARCHAR(100),
        duty_rate_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
        tax_rate_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
        cess_rate_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
        anti_dumping_rate_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
        restricted BOOLEAN NOT NULL DEFAULT FALSE,
        license_required BOOLEAN NOT NULL DEFAULT FALSE,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_customs_hs_code UNIQUE (organization_id, hs_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_customs_hs_org ON customs_hs_classifications(organization_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS customs_declarations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        declaration_number VARCHAR(60) NOT NULL,
        direction VARCHAR(20) NOT NULL CHECK (direction IN ('import','export')),
        port_code VARCHAR(40) NOT NULL,
        counterparty_name VARCHAR(250) NOT NULL,
        counterparty_country VARCHAR(80) NOT NULL,
        invoice_value NUMERIC(16,2) NOT NULL,
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        freight NUMERIC(14,2) NOT NULL DEFAULT 0,
        insurance NUMERIC(14,2) NOT NULL DEFAULT 0,
        incoterm VARCHAR(20) NOT NULL DEFAULT 'FOB',
        currency_rate NUMERIC(14,6) NOT NULL DEFAULT 1,
        hs_code VARCHAR(20) NOT NULL,
        goods_description TEXT NOT NULL,
        quantity NUMERIC(14,3) NOT NULL DEFAULT 0,
        unit VARCHAR(30),
        origin_country VARCHAR(80) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','classified','assessed','screening','held','cleared','rejected')),
        assessable_value NUMERIC(16,2) NOT NULL DEFAULT 0,
        risk_score NUMERIC(5,2) NOT NULL DEFAULT 0,
        risk_band VARCHAR(20) NOT NULL DEFAULT 'low',
        submitted_at TIMESTAMPTZ,
        cleared_at TIMESTAMPTZ,
        created_by VARCHAR(100),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_customs_declaration_number UNIQUE (organization_id, declaration_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_customs_decl_org ON customs_declarations(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_customs_decl_status ON customs_declarations(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_customs_decl_hs ON customs_declarations(hs_code)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS customs_duty_assessments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        declaration_id UUID NOT NULL,
        assessment_number VARCHAR(60) NOT NULL,
        assessable_value NUMERIC(16,2) NOT NULL,
        duty_amount NUMERIC(16,2) NOT NULL DEFAULT 0,
        tax_amount NUMERIC(16,2) NOT NULL DEFAULT 0,
        cess_amount NUMERIC(16,2) NOT NULL DEFAULT 0,
        anti_dumping_amount NUMERIC(16,2) NOT NULL DEFAULT 0,
        total_payable NUMERIC(16,2) NOT NULL DEFAULT 0,
        currency_rate NUMERIC(14,6) NOT NULL DEFAULT 1,
        rules JSONB,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','confirmed','paid')),
        confirmed_by VARCHAR(100),
        confirmed_at TIMESTAMPTZ,
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_customs_assessment_number UNIQUE (organization_id, assessment_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_customs_assess_org_decl ON customs_duty_assessments(organization_id, declaration_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS customs_screenings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        declaration_id UUID NOT NULL,
        party_name VARCHAR(250) NOT NULL,
        party_country VARCHAR(80) NOT NULL,
        screening_ref VARCHAR(60) NOT NULL,
        match_score NUMERIC(5,2) NOT NULL DEFAULT 0,
        matches JSONB,
        disposition VARCHAR(20) NOT NULL CHECK (disposition IN ('clear','review','blocked')),
        screened_by VARCHAR(100),
        screened_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_customs_screen_org_decl ON customs_screenings(organization_id, declaration_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_customs_screen_disposition ON customs_screenings(organization_id, disposition)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS customs_origin_certificates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        declaration_id UUID NOT NULL,
        certificate_number VARCHAR(60) NOT NULL,
        issuing_authority VARCHAR(200) NOT NULL,
        issuing_country VARCHAR(80) NOT NULL,
        issue_date DATE NOT NULL,
        expiry_date DATE NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','issued','verified','expired','rejected')),
        verified_by VARCHAR(100),
        verified_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_customs_certificate_number UNIQUE (organization_id, certificate_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_customs_cert_org_decl ON customs_origin_certificates(organization_id, declaration_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS customs_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        declaration_id UUID NOT NULL,
        event_type VARCHAR(60) NOT NULL,
        actor_id VARCHAR(100),
        description TEXT,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_customs_event_org_decl ON customs_events(organization_id, declaration_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS customs_events`);
    await runner.query(`DROP TABLE IF EXISTS customs_origin_certificates`);
    await runner.query(`DROP TABLE IF EXISTS customs_screenings`);
    await runner.query(`DROP TABLE IF EXISTS customs_duty_assessments`);
    await runner.query(`DROP TABLE IF EXISTS customs_declarations`);
    await runner.query(`DROP TABLE IF EXISTS customs_hs_classifications`);
  }
}
