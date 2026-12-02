import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Return Management / RMA System: returns, return lines, pickups,
 * inspections and refunds. Additive and reversible; PostgreSQL only,
 * with SQLite parity provided by TypeORM synchronisation in development.
 */
export class ReturnManagement20261215000000 implements MigrationInterface {
  name = 'ReturnManagement20261215000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rma_returns (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        return_number VARCHAR(60) NOT NULL,
        order_id UUID,
        order_ref VARCHAR(160) NOT NULL DEFAULT '',
        customer_id UUID,
        customer_name VARCHAR(160) NOT NULL DEFAULT '',
        customer_email VARCHAR(240) NOT NULL DEFAULT '',
        line_items JSONB NOT NULL DEFAULT '[]'::jsonb,
        total_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'requested'
          CHECK (status IN ('requested','approved','rejected','pickup_scheduled','in_transit','received','inspected','refunded','replaced','restocked','closed','cancelled')),
        reason VARCHAR(40) NOT NULL DEFAULT ''
          CHECK (reason IN ('damaged','defective','wrong_item','not_as_described','late_delivery','duplicate_order','customer_changed_mind','warranty_claim','quality_issue','other')),
        description TEXT NOT NULL DEFAULT '',
        admin_notes TEXT NOT NULL DEFAULT '',
        refund_method VARCHAR(30) NOT NULL DEFAULT 'original_payment'
          CHECK (refund_method IN ('original_payment','store_credit','bank_transfer','wallet_credit','replacement_only')),
        refund_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (refund_amount >= 0),
        restocking_fee NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (restocking_fee >= 0),
        requested_at TIMESTAMPTZ,
        approved_at TIMESTAMPTZ,
        rejected_at TIMESTAMPTZ,
        pickup_scheduled_at TIMESTAMPTZ,
        received_at TIMESTAMPTZ,
        inspected_at TIMESTAMPTZ,
        refunded_at TIMESTAMPTZ,
        closed_at TIMESTAMPTZ,
        approved_by UUID,
        rejected_by UUID,
        received_by UUID,
        inspected_by UUID,
        rejection_reason TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_rma_return_number" ON rma_returns (organization_id, return_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rma_org_status" ON rma_returns (organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rma_org_order" ON rma_returns (organization_id, order_ref)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rma_return_lines (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        return_id UUID NOT NULL,
        sku VARCHAR(100) NOT NULL,
        product_name VARCHAR(240) NOT NULL DEFAULT '',
        quantity NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
        unit_price NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
        reason VARCHAR(40) NOT NULL DEFAULT ''
          CHECK (reason IN ('damaged','defective','wrong_item','not_as_described','late_delivery','duplicate_order','customer_changed_mind','warranty_claim','quality_issue','other')),
        condition VARCHAR(40) NOT NULL DEFAULT 'pending',
        photos JSONB NOT NULL DEFAULT '[]'::jsonb,
        inspection_notes TEXT NOT NULL DEFAULT '',
        refund_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (refund_amount >= 0),
        restocking_fee NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (restocking_fee >= 0),
        restocked BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rma_line_org_return" ON rma_return_lines (organization_id, return_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rma_pickups (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        return_id UUID NOT NULL,
        pickup_number VARCHAR(60) NOT NULL,
        carrier_name VARCHAR(160) NOT NULL DEFAULT '',
        vehicle_number VARCHAR(60) NOT NULL DEFAULT '',
        driver_name VARCHAR(160) NOT NULL DEFAULT '',
        scheduled_at TIMESTAMPTZ NOT NULL,
        picked_up_at TIMESTAMPTZ,
        status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
          CHECK (status IN ('scheduled','dispatched','picked_up','completed','failed','cancelled')),
        failure_reason TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_rma_pickup_number" ON rma_pickups (organization_id, pickup_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rma_pickup_org_return" ON rma_pickups (organization_id, return_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rma_pickup_org_date" ON rma_pickups (organization_id, scheduled_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rma_inspections (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        return_id UUID NOT NULL,
        result VARCHAR(40) NOT NULL DEFAULT ''
          CHECK (result IN ('pass','fail','partial','repaired','scrapped','returned_to_stock')),
        findings TEXT NOT NULL DEFAULT '',
        recommended_action TEXT NOT NULL DEFAULT '',
        estimated_repair_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (estimated_repair_cost >= 0),
        requires_repair BOOLEAN NOT NULL DEFAULT false,
        can_restock BOOLEAN NOT NULL DEFAULT false,
        inspected_by UUID,
        inspected_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rma_inspection_org_return" ON rma_inspections (organization_id, return_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rma_refunds (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        return_id UUID NOT NULL,
        refund_number VARCHAR(60) NOT NULL,
        amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
        method VARCHAR(30) NOT NULL DEFAULT 'original_payment'
          CHECK (method IN ('original_payment','store_credit','bank_transfer','wallet_credit','replacement_only')),
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','processing','completed','failed','reversed')),
        transaction_id VARCHAR(100) NOT NULL DEFAULT '',
        failure_reason TEXT NOT NULL DEFAULT '',
        processed_at TIMESTAMPTZ,
        processed_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_rma_refund_number" ON rma_refunds (organization_id, refund_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rma_refund_org_return" ON rma_refunds (organization_id, return_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS rma_refunds`);
    await runner.query(`DROP TABLE IF EXISTS rma_inspections`);
    await runner.query(`DROP TABLE IF EXISTS rma_pickups`);
    await runner.query(`DROP TABLE IF EXISTS rma_return_lines`);
    await runner.query(`DROP TABLE IF EXISTS rma_returns`);
  }
}
