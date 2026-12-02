import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tax Determination Engine.
 *
 * Tables:
 *   tax_rates           - configured rates with effective date windows
 *   tax_documents       - saved determinations with reconcilable totals
 *   tax_document_lines  - per-line taxed rows
 *   tax_exemptions      - reusable customer/product exemption profiles
 *   tax_events          - append-only determination timeline
 */
export class TaxEngine20261221010000 implements MigrationInterface {
  name = 'TaxEngine20261221010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tax_rates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        jurisdiction VARCHAR(40) NOT NULL,
        category VARCHAR(20) NOT NULL DEFAULT 'gst',
        rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (rate_pct >= 0 AND rate_pct <= 100),
        effective_from DATE NOT NULL,
        effective_to DATE,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tax_rate_org ON tax_rates(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tax_rate_code ON tax_rates(organization_id, code)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tax_rate_jur ON tax_rates(organization_id, jurisdiction)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tax_documents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        reference VARCHAR(60) NOT NULL,
        category VARCHAR(20) NOT NULL DEFAULT 'gst',
        supplier_region VARCHAR(40) NOT NULL,
        recipient_region VARCHAR(40) NOT NULL,
        supply_type VARCHAR(20) NOT NULL
          CHECK (supply_type IN ('intrastate','interstate','export','import')),
        charge_basis VARCHAR(20) NOT NULL DEFAULT 'forward'
          CHECK (charge_basis IN ('forward','reverse')),
        document_date DATE NOT NULL,
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        taxable_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (taxable_amount >= 0),
        exempt_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (exempt_amount >= 0),
        central_tax NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (central_tax >= 0),
        state_tax NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (state_tax >= 0),
        integrated_tax NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (integrated_tax >= 0),
        total_tax NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (total_tax >= 0),
        grand_total NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (grand_total >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','finalized','voided')),
        finalized_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tax_document_reference UNIQUE (organization_id, reference)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tax_doc_org ON tax_documents(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tax_doc_status ON tax_documents(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tax_document_lines (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        document_id UUID NOT NULL REFERENCES tax_documents(id) ON DELETE CASCADE,
        line_no INTEGER NOT NULL,
        description VARCHAR(200) NOT NULL,
        taxable_amount NUMERIC(18,2) NOT NULL CHECK (taxable_amount >= 0),
        rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0,
        exempt_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        effective_taxable NUMERIC(18,2) NOT NULL DEFAULT 0,
        tax_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        central_tax NUMERIC(18,2) NOT NULL DEFAULT 0,
        state_tax NUMERIC(18,2) NOT NULL DEFAULT 0,
        integrated_tax NUMERIC(18,2) NOT NULL DEFAULT 0,
        charge_basis VARCHAR(20) NOT NULL DEFAULT 'forward',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tax_line_no UNIQUE (document_id, line_no)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tax_line_org ON tax_document_lines(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tax_line_doc ON tax_document_lines(organization_id, document_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tax_exemptions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(60) NOT NULL,
        customer_ref VARCHAR(120) NOT NULL,
        jurisdiction VARCHAR(40) NOT NULL DEFAULT 'all',
        exemption_pct NUMERIC(7,4) NOT NULL DEFAULT 100 CHECK (exemption_pct >= 0 AND exemption_pct <= 100),
        reason VARCHAR(200) NOT NULL,
        valid_from DATE NOT NULL,
        valid_to DATE,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tax_exempt_org ON tax_exemptions(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tax_exempt_customer ON tax_exemptions(organization_id, customer_ref)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tax_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        document_id UUID NOT NULL REFERENCES tax_documents(id) ON DELETE CASCADE,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tax_event_org ON tax_events(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tax_event_doc ON tax_events(organization_id, document_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS tax_events`);
    await runner.query(`DROP TABLE IF EXISTS tax_exemptions`);
    await runner.query(`DROP TABLE IF EXISTS tax_document_lines`);
    await runner.query(`DROP TABLE IF EXISTS tax_documents`);
    await runner.query(`DROP TABLE IF EXISTS tax_rates`);
  }
}