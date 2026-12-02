import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Freight Invoice Audit & Payment.
 *
 * Tables:
 *   freight_rate_cards       - contracted carrier rates per lane/mode
 *   freight_audit_invoices   - carrier invoices submitted for audit
 *   freight_audit_findings   - audit exceptions raised against an invoice
 *   freight_payment_runs     - consolidated payments over approved invoices
 *   freight_events           - append-only audit timeline
 *
 * NOTE: the invoice table is named `freight_audit_invoices` (not
 * `freight_invoices`) because the live freight module already owns
 * `freight_invoices` with a different schema.
 */
export class FreightAudit20261231130000 implements MigrationInterface {
  name = 'FreightAudit20261231130000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS freight_rate_cards (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        carrier VARCHAR(200) NOT NULL,
        origin VARCHAR(120),
        destination VARCHAR(120),
        mode VARCHAR(10) NOT NULL DEFAULT 'ltl'
          CHECK (mode IN ('ftl','ltl','parcel','ocean','air','rail')),
        base_rate NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (base_rate >= 0),
        per_kg_rate NUMERIC(10,4) NOT NULL DEFAULT 0 CHECK (per_kg_rate >= 0),
        min_charge NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (min_charge >= 0),
        fuel_surcharge_pct NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (fuel_surcharge_pct >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        effective_from DATE,
        effective_to DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','inactive')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_frc_org ON freight_rate_cards(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_frc_carrier ON freight_rate_cards(organization_id, carrier)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_frc_status ON freight_rate_cards(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_frc_lane ON freight_rate_cards(organization_id, origin, destination, mode)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS freight_audit_invoices (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        carrier VARCHAR(200) NOT NULL,
        invoice_number VARCHAR(60) NOT NULL,
        shipment_ref VARCHAR(80),
        origin VARCHAR(120),
        destination VARCHAR(120),
        mode VARCHAR(10) NOT NULL DEFAULT 'ltl'
          CHECK (mode IN ('ftl','ltl','parcel','ocean','air','rail')),
        weight_kg NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (weight_kg >= 0),
        billed_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (billed_amount >= 0),
        fuel_surcharge NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (fuel_surcharge >= 0),
        accessorials_total NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (accessorials_total >= 0),
        expected_amount NUMERIC(14,2),
        variance_amount NUMERIC(14,2),
        invoice_date DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','audited','approved','disputed','paid','rejected')),
        payment_run_id UUID,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_freight_audit_invoice_number UNIQUE (organization_id, invoice_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fai_org ON freight_audit_invoices(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fai_carrier ON freight_audit_invoices(organization_id, carrier)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fai_status ON freight_audit_invoices(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fai_payment_run ON freight_audit_invoices(payment_run_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS freight_audit_findings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        invoice_id UUID NOT NULL REFERENCES freight_audit_invoices(id) ON DELETE CASCADE,
        type VARCHAR(20) NOT NULL
          CHECK (type IN ('rate_mismatch','duplicate','accessorial','weight','fuel','tolerance')),
        severity VARCHAR(10) NOT NULL DEFAULT 'medium'
          CHECK (severity IN ('info','low','medium','high')),
        expected_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        billed_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        variance_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','accepted','waived','resolved')),
        detail TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_faf_org ON freight_audit_findings(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_faf_invoice ON freight_audit_findings(organization_id, invoice_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_faf_status ON freight_audit_findings(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS freight_payment_runs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        run_number VARCHAR(60) NOT NULL,
        invoice_count INT NOT NULL DEFAULT 0,
        total_amount NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','posted','paid')),
        posted_on DATE,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_freight_payment_run_number UNIQUE (organization_id, run_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fpr_org ON freight_payment_runs(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fpr_status ON freight_payment_runs(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS freight_events (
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
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_freight_events_org ON freight_events(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_freight_events_entity ON freight_events(organization_id, entity_type, entity_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_freight_events_created ON freight_events(organization_id, created_at)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS freight_events`);
    await runner.query(`DROP TABLE IF EXISTS freight_payment_runs`);
    await runner.query(`DROP TABLE IF EXISTS freight_audit_findings`);
    await runner.query(`DROP TABLE IF EXISTS freight_audit_invoices`);
    await runner.query(`DROP TABLE IF EXISTS freight_rate_cards`);
  }
}
