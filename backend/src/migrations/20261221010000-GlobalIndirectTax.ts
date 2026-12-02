import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Global Indirect Tax Determination & Compliance Engine.
 *
 * Tables:
 *   tax_jurisdictions            - tax authorities / jurisdictions
 *   tax_rates                    - versioned, effective-dated rates
 *   tax_exemption_certificates   - customer/supplier exemption certificates
 *   tax_determinations           - immutable per-supply tax determinations
 *   tax_filing_periods           - aggregated filing periods
 */
export class GlobalIndirectTax20261221010000 implements MigrationInterface {
  name = 'GlobalIndirectTax20261221010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tax_jurisdictions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(160) NOT NULL,
        country VARCHAR(2) NOT NULL,
        tax_system VARCHAR(20) NOT NULL DEFAULT 'vat'
          CHECK (tax_system IN ('vat','gst','sales_tax','hst','consumption_tax')),
        base_rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (base_rate_pct >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        filing_frequency VARCHAR(12) NOT NULL DEFAULT 'monthly'
          CHECK (filing_frequency IN ('monthly','quarterly','annual')),
        reverse_charge BOOLEAN NOT NULL DEFAULT TRUE,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tax_jurisdiction_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tax_jurisdiction_org ON tax_jurisdictions(organization_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tax_rates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        jurisdiction_id UUID NOT NULL REFERENCES tax_jurisdictions(id) ON DELETE CASCADE,
        category VARCHAR(20) NOT NULL DEFAULT 'standard'
          CHECK (category IN ('standard','reduced','super_reduced','zero','exempt')),
        supply_type VARCHAR(12) NOT NULL DEFAULT 'goods'
          CHECK (supply_type IN ('goods','services')),
        region VARCHAR(40),
        rate_pct NUMERIC(7,4) NOT NULL CHECK (rate_pct >= 0 AND rate_pct <= 100),
        effective_from DATE NOT NULL,
        effective_to DATE,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_tax_rate_window CHECK (effective_to IS NULL OR effective_to >= effective_from)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tax_rate_org ON tax_rates(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tax_rate_jurisdiction ON tax_rates(organization_id, jurisdiction_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tax_rate_category ON tax_rates(organization_id, jurisdiction_id, category)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tax_exemption_certificates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(60) NOT NULL,
        jurisdiction_id UUID NOT NULL REFERENCES tax_jurisdictions(id) ON DELETE CASCADE,
        party_name VARCHAR(200) NOT NULL,
        exemption_kind VARCHAR(20) NOT NULL DEFAULT 'resale'
          CHECK (exemption_kind IN ('resale','manufacturing','government','diplomatic','charitable','agricultural','export','other')),
        issued_on DATE NOT NULL,
        expires_on DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','expired','revoked')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_tax_certificate_window CHECK (expires_on IS NULL OR expires_on >= issued_on)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tax_certificate_org ON tax_exemption_certificates(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tax_certificate_status ON tax_exemption_certificates(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tax_determinations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        reference VARCHAR(40) NOT NULL,
        jurisdiction_id UUID NOT NULL REFERENCES tax_jurisdictions(id) ON DELETE CASCADE,
        direction VARCHAR(12) NOT NULL DEFAULT 'sale'
          CHECK (direction IN ('sale','purchase')),
        supply_type VARCHAR(12) NOT NULL DEFAULT 'goods'
          CHECK (supply_type IN ('goods','services')),
        category VARCHAR(20) NOT NULL DEFAULT 'standard'
          CHECK (category IN ('standard','reduced','super_reduced','zero','exempt')),
        region VARCHAR(40),
        taxable_base NUMERIC(18,2) NOT NULL CHECK (taxable_base >= 0),
        rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (rate_pct >= 0),
        tax_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        reverse_charge BOOLEAN NOT NULL DEFAULT FALSE,
        exempt BOOLEAN NOT NULL DEFAULT FALSE,
        certificate_id UUID REFERENCES tax_exemption_certificates(id) ON DELETE SET NULL,
        rounding_method VARCHAR(12) NOT NULL DEFAULT 'line'
          CHECK (rounding_method IN ('line','invoice','bankers')),
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        determined_at DATE NOT NULL,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tax_determination_org ON tax_determinations(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tax_determination_jurisdiction ON tax_determinations(organization_id, jurisdiction_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tax_determination_direction ON tax_determinations(organization_id, direction)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tax_determination_created ON tax_determinations(organization_id, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tax_filing_periods (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        jurisdiction_id UUID NOT NULL REFERENCES tax_jurisdictions(id) ON DELETE CASCADE,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        due_date DATE NOT NULL,
        status VARCHAR(12) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','prepared','filed','paid')),
        taxable_sales NUMERIC(18,2) NOT NULL DEFAULT 0,
        output_tax NUMERIC(18,2) NOT NULL DEFAULT 0,
        taxable_purchases NUMERIC(18,2) NOT NULL DEFAULT 0,
        input_tax NUMERIC(18,2) NOT NULL DEFAULT 0,
        net_payable NUMERIC(18,2) NOT NULL DEFAULT 0,
        prepared_at TIMESTAMPTZ,
        filed_at TIMESTAMPTZ,
        paid_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tax_filing_period UNIQUE (organization_id, jurisdiction_id, period)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tax_filing_org ON tax_filing_periods(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tax_filing_status ON tax_filing_periods(organization_id, status)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS tax_filing_periods`);
    await runner.query(`DROP TABLE IF EXISTS tax_determinations`);
    await runner.query(`DROP TABLE IF EXISTS tax_exemption_certificates`);
    await runner.query(`DROP TABLE IF EXISTS tax_rates`);
    await runner.query(`DROP TABLE IF EXISTS tax_jurisdictions`);
  }
}