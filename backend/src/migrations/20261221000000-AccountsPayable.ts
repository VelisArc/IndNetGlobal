import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Accounts Payable & Invoice Automation.
 *
 * Tables:
 *   ap_invoices          - vendor invoice headers with lifecycle status
 *   ap_invoice_lines     - invoice lines with PO/receipt data for matching
 *   ap_match_results     - persisted three-way match outcomes
 *   ap_payment_runs      - grouped single-currency payment batches
 *   ap_payment_run_items - invoices enrolled in a payment run
 *   ap_events            - append-only entity timeline
 */
export class AccountsPayable20261221000000 implements MigrationInterface {
  name = 'AccountsPayable20261221000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ap_invoices (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        vendor_ref VARCHAR(100) NOT NULL,
        vendor_name VARCHAR(200),
        invoice_number VARCHAR(80) NOT NULL,
        invoice_date DATE NOT NULL,
        due_date DATE,
        currency VARCHAR(3) NOT NULL DEFAULT 'USD',
        payment_terms VARCHAR(60),
        subtotal NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
        tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
        total_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
        status VARCHAR(24) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','pending_approval','approved','scheduled','paid','rejected','on_hold')),
        po_ref VARCHAR(80),
        receipt_ref VARCHAR(80),
        early_discount_pct NUMERIC(5,2) NOT NULL DEFAULT 0
          CHECK (early_discount_pct >= 0 AND early_discount_pct <= 100),
        early_discount_days INTEGER NOT NULL DEFAULT 0 CHECK (early_discount_days >= 0),
        early_discount_net_days INTEGER NOT NULL DEFAULT 0 CHECK (early_discount_net_days >= 0),
        duplicate_of UUID,
        tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0 AND tax_rate <= 100),
        notes TEXT,
        created_by VARCHAR(100),
        approved_by VARCHAR(100),
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_ap_invoice_number UNIQUE (organization_id, vendor_ref, invoice_number)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ap_invoice_org ON ap_invoices(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ap_invoice_status ON ap_invoices(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ap_invoice_vendor ON ap_invoices(organization_id, vendor_ref)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ap_invoice_due ON ap_invoices(organization_id, due_date)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ap_invoice_lines (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        invoice_id UUID NOT NULL REFERENCES ap_invoices(id) ON DELETE CASCADE,
        line_number INTEGER NOT NULL DEFAULT 1 CHECK (line_number > 0),
        description VARCHAR(255) NOT NULL,
        quantity NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
        unit_price NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
        line_total NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
        gl_account VARCHAR(40),
        ordered_quantity NUMERIC(14,3) CHECK (ordered_quantity IS NULL OR ordered_quantity >= 0),
        ordered_unit_price NUMERIC(14,4) CHECK (ordered_unit_price IS NULL OR ordered_unit_price >= 0),
        received_quantity NUMERIC(14,3) CHECK (received_quantity IS NULL OR received_quantity >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ap_line_org ON ap_invoice_lines(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ap_line_invoice ON ap_invoice_lines(organization_id, invoice_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ap_match_results (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        invoice_id UUID NOT NULL REFERENCES ap_invoices(id) ON DELETE CASCADE,
        status VARCHAR(20) NOT NULL
          CHECK (status IN ('matched','tolerance','mismatch','unmatched')),
        invoice_total NUMERIC(14,2) NOT NULL DEFAULT 0,
        ordered_total NUMERIC(14,2) NOT NULL DEFAULT 0,
        received_total NUMERIC(14,2) NOT NULL DEFAULT 0,
        amount_variance NUMERIC(14,2) NOT NULL DEFAULT 0,
        max_amount_variance NUMERIC(14,2) NOT NULL DEFAULT 0,
        unmatched_lines INTEGER NOT NULL DEFAULT 0 CHECK (unmatched_lines >= 0),
        quantity_tolerance_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
        amount_tolerance_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
        matched_by VARCHAR(100),
        matched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ap_match_org ON ap_match_results(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ap_match_invoice ON ap_match_results(organization_id, invoice_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ap_payment_runs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        name VARCHAR(200) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'USD',
        scheduled_date DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','approved','paid','cancelled')),
        total_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
        discount_total NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (discount_total >= 0),
        item_count INTEGER NOT NULL DEFAULT 0 CHECK (item_count >= 0),
        created_by VARCHAR(100),
        approved_by VARCHAR(100),
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ap_run_org ON ap_payment_runs(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ap_run_status ON ap_payment_runs(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ap_payment_run_items (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        payment_run_id UUID NOT NULL REFERENCES ap_payment_runs(id) ON DELETE CASCADE,
        invoice_id UUID NOT NULL REFERENCES ap_invoices(id) ON DELETE RESTRICT,
        invoice_number VARCHAR(80),
        gross_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (gross_amount >= 0),
        discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
        net_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (net_amount >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ap_runitem_org ON ap_payment_run_items(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ap_runitem_run ON ap_payment_run_items(organization_id, payment_run_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ap_events (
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
      `CREATE INDEX IF NOT EXISTS idx_ap_event_org ON ap_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ap_event_entity ON ap_events(organization_id, entity_type, entity_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS ap_events`);
    await runner.query(`DROP TABLE IF EXISTS ap_payment_run_items`);
    await runner.query(`DROP TABLE IF EXISTS ap_payment_runs`);
    await runner.query(`DROP TABLE IF EXISTS ap_match_results`);
    await runner.query(`DROP TABLE IF EXISTS ap_invoice_lines`);
    await runner.query(`DROP TABLE IF EXISTS ap_invoices`);
  }
}