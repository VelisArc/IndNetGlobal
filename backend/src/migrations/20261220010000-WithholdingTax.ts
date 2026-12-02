import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Withholding Tax (TDS / TCS).
 *
 * Tables:
 *   wht_sections    - governed section master (rate, threshold, nature)
 *   wht_deductions  - per-payment deduction ledger
 *   wht_challans    - government challan deposits
 *   wht_events      - append-only lifecycle timeline
 */
export class WithholdingTax20261220010000 implements MigrationInterface {
  name = 'WithholdingTax20261220010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wht_sections (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        kind VARCHAR(10) NOT NULL DEFAULT 'tds' CHECK (kind IN ('tds','tcs')),
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (rate_pct >= 0 AND rate_pct <= 100),
        threshold_amount NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (threshold_amount >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
        effective_from DATE,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_wht_section UNIQUE (organization_id, kind, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_wht_section_org ON wht_sections(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_wht_section_status ON wht_sections(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wht_challans (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        kind VARCHAR(10) NOT NULL DEFAULT 'tds' CHECK (kind IN ('tds','tcs')),
        bsr_code VARCHAR(7) NOT NULL CHECK (bsr_code ~ '^[0-9]{7}$'),
        challan_number VARCHAR(20) NOT NULL,
        challan_date DATE NOT NULL,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        amount NUMERIC(16,2) NOT NULL CHECK (amount > 0),
        status VARCHAR(20) NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','reconciled')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_wht_challan UNIQUE (organization_id, bsr_code, challan_number)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_wht_challan_org ON wht_challans(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_wht_challan_period ON wht_challans(organization_id, period)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wht_deductions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        section_id UUID NOT NULL REFERENCES wht_sections(id),
        deductee_name VARCHAR(200) NOT NULL,
        deductee_pan VARCHAR(10),
        payment_date DATE NOT NULL,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        amount NUMERIC(16,2) NOT NULL CHECK (amount > 0),
        applied_rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0,
        taxable_amount NUMERIC(16,2) NOT NULL DEFAULT 0,
        tax_amount NUMERIC(16,2) NOT NULL DEFAULT 0,
        certificate_rate_pct NUMERIC(7,4),
        status VARCHAR(20) NOT NULL DEFAULT 'recorded'
          CHECK (status IN ('recorded','deposited','adjusted')),
        challan_id UUID REFERENCES wht_challans(id),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_wht_ded_org ON wht_deductions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_wht_ded_section ON wht_deductions(organization_id, section_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_wht_ded_period ON wht_deductions(organization_id, period)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_wht_ded_status ON wht_deductions(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wht_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        action VARCHAR(80) NOT NULL,
        period VARCHAR(40),
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_wht_event_org ON wht_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_wht_event_period ON wht_events(organization_id, period)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS wht_events`);
    await runner.query(`DROP TABLE IF EXISTS wht_challans`);
    await runner.query(`DROP TABLE IF EXISTS wht_deductions`);
    await runner.query(`DROP TABLE IF EXISTS wht_sections`);
  }
}