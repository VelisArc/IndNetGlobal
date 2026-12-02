import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Dynamic Discounting (early-payment offers, captures, supplier profiles)
 * and RMA Lifecycle (reverse-logistics authorisations, items, inspections,
 * shipments, reason catalogue and daily analytics).
 *
 * Additive only. SQLite is driven by entity metadata + synchronize(), so the
 * migration is a no-op there.
 */
export class DynamicDiscountingRmaLifecycle20261230050000
  implements MigrationInterface
{
  name = 'DynamicDiscountingRmaLifecycle20261230050000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    // ---------------- Dynamic discounting ----------------
    await runner.query(`
      CREATE TABLE IF NOT EXISTS discount_programs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        currency VARCHAR(8) NOT NULL DEFAULT 'INR',
        min_annualized_return NUMERIC(5,2) NOT NULL DEFAULT 12,
        min_discount_pct NUMERIC(5,2) NOT NULL DEFAULT 0.5,
        max_discount_pct NUMERIC(5,2) NOT NULL DEFAULT 8,
        min_days_early INTEGER NOT NULL DEFAULT 1,
        max_days_early INTEGER NOT NULL DEFAULT 90,
        applies_to VARCHAR(20) NOT NULL DEFAULT 'all',
        supplier_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        budget NUMERIC(18,2),
        budget_used NUMERIC(18,2) NOT NULL DEFAULT 0,
        funding_source VARCHAR(120),
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        created_by UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(`
      CREATE TABLE IF NOT EXISTS discount_offers (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        program_id UUID NOT NULL,
        supplier_id UUID,
        supplier_name VARCHAR(200),
        invoice_id UUID,
        invoice_number VARCHAR(100) NOT NULL,
        invoice_amount NUMERIC(18,2) NOT NULL,
        invoice_date DATE NOT NULL,
        due_date DATE NOT NULL,
        days_early INTEGER NOT NULL DEFAULT 0,
        offer_type VARCHAR(20) NOT NULL DEFAULT 'dynamic',
        discount_pct NUMERIC(5,2) NOT NULL,
        discount_amount NUMERIC(18,2) NOT NULL,
        net_amount NUMERIC(18,2) NOT NULL,
        effective_apr NUMERIC(6,2) NOT NULL,
        pay_by_date DATE NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'offered',
        offered_at TIMESTAMP NOT NULL DEFAULT NOW(),
        decided_by UUID,
        decided_at TIMESTAMP,
        paid_at TIMESTAMP,
        payment_reference VARCHAR(200),
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_by UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(`
      CREATE TABLE IF NOT EXISTS discount_payments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        offer_id UUID NOT NULL,
        amount_paid NUMERIC(18,2) NOT NULL,
        discount_captured NUMERIC(18,2) NOT NULL,
        method VARCHAR(60) NOT NULL DEFAULT 'bank_transfer',
        reference VARCHAR(200),
        paid_at TIMESTAMP NOT NULL DEFAULT NOW(),
        created_by UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(`
      CREATE TABLE IF NOT EXISTS supplier_discount_profiles (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        supplier_id UUID NOT NULL,
        supplier_name VARCHAR(200) NOT NULL DEFAULT '',
        offers_total INTEGER NOT NULL DEFAULT 0,
        offers_accepted INTEGER NOT NULL DEFAULT 0,
        total_discount_captured NUMERIC(18,2) NOT NULL DEFAULT 0,
        avg_discount_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
        last_offer_at TIMESTAMP,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_discount_profile_org_supplier ON supplier_discount_profiles (organization_id, supplier_id)`,
    );
    for (const [name, table, cols] of [
      ['IDX_discount_program_org_status', 'discount_programs', 'organization_id, status'],
      ['IDX_discount_offer_org_status', 'discount_offers', 'organization_id, status'],
      ['IDX_discount_offer_supplier', 'discount_offers', 'organization_id, supplier_id'],
      ['IDX_discount_offer_invoice', 'discount_offers', 'organization_id, invoice_number'],
      ['IDX_discount_payment_offer', 'discount_payments', 'organization_id, offer_id'],
    ] as Array<[string, string, string]>) {
      await runner.query(
        `CREATE INDEX IF NOT EXISTS ${name} ON ${table} (${cols})`,
      );
    }

    // ---------------- RMA lifecycle ----------------
    await runner.query(`
      CREATE TABLE IF NOT EXISTS return_reasons (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        code VARCHAR(60) NOT NULL,
        label VARCHAR(200) NOT NULL,
        category VARCHAR(40) NOT NULL DEFAULT 'other',
        default_disposition VARCHAR(30) NOT NULL DEFAULT 'return_to_supplier',
        restockable BOOLEAN NOT NULL DEFAULT true,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_return_reason_org_code ON return_reasons (organization_id, code)`,
    );
    await runner.query(`
      CREATE TABLE IF NOT EXISTS returns_authorizations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        rma_number VARCHAR(30) NOT NULL,
        type VARCHAR(30) NOT NULL DEFAULT 'supplier_return',
        reference_type VARCHAR(40) NOT NULL DEFAULT 'purchase_order',
        reference_id UUID,
        supplier_id UUID,
        customer_name VARCHAR(200),
        customer_email VARCHAR(200),
        reason_id UUID,
        reason_code VARCHAR(100),
        reason_details TEXT,
        status VARCHAR(20) NOT NULL DEFAULT 'requested',
        requested_by UUID NOT NULL,
        approved_by UUID,
        approved_at TIMESTAMP,
        warehouse_id UUID,
        carrier VARCHAR(120),
        tracking_number VARCHAR(200),
        expected_at TIMESTAMP,
        received_at TIMESTAMP,
        completed_at TIMESTAMP,
        refund_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        recovered_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        credit_memo_reference VARCHAR(200),
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(`
      CREATE TABLE IF NOT EXISTS return_items (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        rma_id UUID NOT NULL,
        product_id UUID,
        sku VARCHAR(120),
        description VARCHAR(300) NOT NULL,
        qty_requested INTEGER NOT NULL DEFAULT 1,
        qty_received INTEGER NOT NULL DEFAULT 0,
        qty_accepted INTEGER NOT NULL DEFAULT 0,
        condition VARCHAR(20),
        disposition VARCHAR(30) NOT NULL DEFAULT 'pending',
        unit_cost NUMERIC(18,2) NOT NULL DEFAULT 0,
        line_recovery NUMERIC(18,2) NOT NULL DEFAULT 0,
        restocked_at TIMESTAMP,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(`
      CREATE TABLE IF NOT EXISTS return_inspections (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        rma_id UUID NOT NULL,
        item_id UUID,
        inspector_id UUID NOT NULL,
        findings TEXT,
        passed BOOLEAN NOT NULL DEFAULT false,
        photos JSONB NOT NULL DEFAULT '[]'::jsonb,
        inspected_at TIMESTAMP NOT NULL DEFAULT NOW(),
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(`
      CREATE TABLE IF NOT EXISTS return_shipments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        rma_id UUID NOT NULL,
        direction VARCHAR(20) NOT NULL DEFAULT 'inbound',
        carrier VARCHAR(120),
        tracking_number VARCHAR(200),
        label_url VARCHAR(500),
        cost NUMERIC(18,2) NOT NULL DEFAULT 0,
        shipped_at TIMESTAMP,
        delivered_at TIMESTAMP,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(`
      CREATE TABLE IF NOT EXISTS returns_analytics (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        snapshot_date DATE NOT NULL,
        rmas_opened INTEGER NOT NULL DEFAULT 0,
        rmas_completed INTEGER NOT NULL DEFAULT 0,
        rmas_overdue INTEGER NOT NULL DEFAULT 0,
        refund_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        recovered_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        recovery_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
        top_reason VARCHAR(120) NOT NULL DEFAULT '',
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_returns_analytics_org_date ON returns_analytics (organization_id, snapshot_date)`,
    );
    for (const [name, table, cols] of [
      ['IDX_rma_org_status', 'returns_authorizations', 'organization_id, status'],
      ['IDX_rma_org_number', 'returns_authorizations', 'organization_id, rma_number'],
      ['IDX_rma_org_supplier', 'returns_authorizations', 'organization_id, supplier_id'],
      ['IDX_return_item_org_rma', 'return_items', 'organization_id, rma_id'],
      ['IDX_return_item_org_sku', 'return_items', 'organization_id, sku'],
      ['IDX_return_inspection_org_rma', 'return_inspections', 'organization_id, rma_id'],
      ['IDX_return_shipment_org_rma', 'return_shipments', 'organization_id, rma_id'],
    ] as Array<[string, string, string]>) {
      await runner.query(
        `CREATE INDEX IF NOT EXISTS ${name} ON ${table} (${cols})`,
      );
    }
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'returns_analytics',
      'return_shipments',
      'return_inspections',
      'return_items',
      'returns_authorizations',
      'return_reasons',
      'supplier_discount_profiles',
      'discount_payments',
      'discount_offers',
      'discount_programs',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
