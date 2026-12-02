import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Withholding Tax (TDS / TCS) Management.
 *
 * Tables:
 *   withholding_sections      - governed TDS/TCS sections with rate + threshold
 *   withholding_deductees     - persons/businesses tax is withheld from
 *   withholding_transactions  - payments that attract withholding
 *   withholding_deductions    - computed tax linked to a government challan
 *   withholding_certificates  - quarterly Form 16A/16B certificates
 *   withholding_events        - append-only entity timeline
 */
export class WithholdingTax20261221010000 implements MigrationInterface {
  name = 'WithholdingTax20261221010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS withholding_sections (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        kind VARCHAR(10) NOT NULL DEFAULT 'tds' CHECK (kind IN ('tds','tcs')),
        applies_to VARCHAR(200),
        rate_percent NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (rate_percent >= 0 AND rate_percent <= 100),
        threshold_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (threshold_amount >= 0),
        higher_rate_percent NUMERIC(6,2) CHECK (higher_rate_percent IS NULL OR (higher_rate_percent >= 0 AND higher_rate_percent <= 100)),
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_withholding_section_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_section_org ON withholding_sections(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_section_kind ON withholding_sections(organization_id, kind)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS withholding_deductees (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        name VARCHAR(240) NOT NULL,
        pan VARCHAR(20),
        tan VARCHAR(20),
        deductee_type VARCHAR(30) NOT NULL DEFAULT 'company',
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_deductee_org ON withholding_deductees(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_deductee_pan ON withholding_deductees(organization_id, pan)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS withholding_transactions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        voucher_no VARCHAR(60) NOT NULL,
        deductee_id UUID NOT NULL REFERENCES withholding_deductees(id) ON DELETE RESTRICT,
        section_id UUID NOT NULL REFERENCES withholding_sections(id) ON DELETE RESTRICT,
        nature_of_payment VARCHAR(200),
        gross_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (gross_amount >= 0),
        paid_on DATE,
        deduct_on DATE,
        pan_available BOOLEAN NOT NULL DEFAULT TRUE,
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','deducted','certificate_issued','closed')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_tx_org ON withholding_transactions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_tx_deductee ON withholding_transactions(organization_id, deductee_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_tx_status ON withholding_transactions(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS withholding_deductions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        transaction_id UUID NOT NULL REFERENCES withholding_transactions(id) ON DELETE CASCADE,
        section_id UUID NOT NULL REFERENCES withholding_sections(id) ON DELETE RESTRICT,
        rate_percent NUMERIC(6,2) NOT NULL DEFAULT 0,
        threshold_applied NUMERIC(14,2) NOT NULL DEFAULT 0,
        taxable_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        tds_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        tcs_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'accrued'
          CHECK (status IN ('accrued','deposited','reconciled')),
        challan_no VARCHAR(60),
        deposited_on DATE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_ded_org ON withholding_deductions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_ded_tx ON withholding_deductions(organization_id, transaction_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_ded_status ON withholding_deductions(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS withholding_certificates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        deductee_id UUID NOT NULL REFERENCES withholding_deductees(id) ON DELETE RESTRICT,
        section_id UUID NOT NULL REFERENCES withholding_sections(id) ON DELETE RESTRICT,
        certificate_number VARCHAR(60) NOT NULL,
        form_type VARCHAR(10) NOT NULL DEFAULT '16A',
        financial_year VARCHAR(10) NOT NULL,
        quarter VARCHAR(4) NOT NULL,
        gross_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        total_deducted NUMERIC(14,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','cancelled')),
        issued_on DATE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_withholding_cert_number UNIQUE (organization_id, certificate_number)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_cert_org ON withholding_certificates(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_cert_deductee ON withholding_certificates(organization_id, deductee_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS withholding_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        entity_type VARCHAR(60) NOT NULL,
        entity_id UUID NOT NULL,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_event_org ON withholding_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_withholding_event_entity ON withholding_events(organization_id, entity_type, entity_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS withholding_events`);
    await runner.query(`DROP TABLE IF EXISTS withholding_certificates`);
    await runner.query(`DROP TABLE IF EXISTS withholding_deductions`);
    await runner.query(`DROP TABLE IF EXISTS withholding_transactions`);
    await runner.query(`DROP TABLE IF EXISTS withholding_deductees`);
    await runner.query(`DROP TABLE IF EXISTS withholding_sections`);
  }
}