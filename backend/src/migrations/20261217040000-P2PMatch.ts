import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Procure-to-Pay Three-Way Match module.
 *
 * Tables:
 *   p2p_supplier_invoices       - supplier invoices (draft → matched → paid)
 *   p2p_three_way_matches       - PO ↔ receipt ↔ invoice match results
 *   p2p_payments                - payments against matched invoices
 *   p2p_match_tolerance_rules   - per-org matching tolerances
 */
export class P2PMatch20261217040000 implements MigrationInterface {
  name = 'P2PMatch20261217040000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS p2p_supplier_invoices (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        po_id UUID,
        invoice_number VARCHAR(100) NOT NULL,
        supplier_id VARCHAR(200) NOT NULL,
        supplier_name VARCHAR(300) NOT NULL,
        total_amount NUMERIC(15,2) NOT NULL,
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        invoice_date DATE,
        due_date DATE,
        tax_details JSONB,
        reference_document VARCHAR(300),
        line_items JSONB,
        status VARCHAR(30) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','submitted','matching','matched','exception','approved_for_payment','paid','rejected','voided')),
        match_result JSONB,
        matched_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        exception_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        notes TEXT,
        rejection_reason TEXT,
        approved_by VARCHAR(100),
        approved_at TIMESTAMPTZ,
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_p2p_invoice_number UNIQUE (organization_id, invoice_number, supplier_id)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_p2p_inv_org ON p2p_supplier_invoices(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_p2p_inv_status ON p2p_supplier_invoices(status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_p2p_inv_po ON p2p_supplier_invoices(po_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS p2p_three_way_matches (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        invoice_id UUID NOT NULL,
        po_id UUID,
        receipt_id UUID,
        po_quantity NUMERIC(12,4) NOT NULL,
        received_quantity NUMERIC(12,4) NOT NULL,
        invoiced_quantity NUMERIC(12,4) NOT NULL,
        po_unit_price NUMERIC(12,2) NOT NULL,
        invoiced_unit_price NUMERIC(12,2) NOT NULL,
        po_amount NUMERIC(15,2) NOT NULL,
        invoiced_amount NUMERIC(15,2) NOT NULL,
        quantity_variance NUMERIC(15,2) NOT NULL,
        price_variance NUMERIC(15,2) NOT NULL,
        amount_variance NUMERIC(15,2) NOT NULL,
        match_status VARCHAR(20) NOT NULL CHECK (match_status IN ('matched','exception')),
        exception_reasons JSONB,
        tolerance_used JSONB,
        resolved_by VARCHAR(100),
        resolved_at TIMESTAMPTZ,
        resolution_notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_p2p_match_invoice FOREIGN KEY (invoice_id) REFERENCES p2p_supplier_invoices(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_p2p_match_org ON p2p_three_way_matches(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_p2p_match_invoice ON p2p_three_way_matches(invoice_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_p2p_match_po ON p2p_three_way_matches(po_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_p2p_match_receipt ON p2p_three_way_matches(receipt_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_p2p_match_status ON p2p_three_way_matches(match_status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS p2p_payments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        invoice_id UUID NOT NULL,
        amount NUMERIC(15,2) NOT NULL,
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','processing','completed','failed','reversed')),
        payment_reference VARCHAR(100),
        payment_date DATE,
        payment_method JSONB,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_p2p_payment_invoice FOREIGN KEY (invoice_id) REFERENCES p2p_supplier_invoices(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_p2p_payment_org ON p2p_payments(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_p2p_payment_invoice ON p2p_payments(invoice_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_p2p_payment_status ON p2p_payments(status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS p2p_match_tolerance_rules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100),
        is_default BOOLEAN NOT NULL DEFAULT false,
        quantity_tolerance_pct NUMERIC(5,2) NOT NULL DEFAULT 2,
        price_tolerance_pct NUMERIC(5,2) NOT NULL DEFAULT 2,
        amount_tolerance NUMERIC(15,2) NOT NULL DEFAULT 0,
        enabled BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_p2p_tol_org ON p2p_match_tolerance_rules(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_p2p_tol_default ON p2p_match_tolerance_rules(is_default)`);

    // Seed a default tolerance rule
    await runner.query(`
      INSERT INTO p2p_match_tolerance_rules
        (organization_id, is_default, quantity_tolerance_pct, price_tolerance_pct, amount_tolerance, enabled)
      VALUES
        (NULL, true, 2, 2, 0, true)
      ON CONFLICT DO NOTHING
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS p2p_match_tolerance_rules`);
    await runner.query(`DROP TABLE IF EXISTS p2p_payments`);
    await runner.query(`DROP TABLE IF EXISTS p2p_three_way_matches`);
    await runner.query(`DROP TABLE IF EXISTS p2p_supplier_invoices`);
  }
}
