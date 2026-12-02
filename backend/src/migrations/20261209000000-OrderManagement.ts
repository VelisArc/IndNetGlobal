import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Customer order management: order capture, credit control, stock
 * allocation, fulfilment waves, shipment, invoicing handover and returns.
 */
export class OrderManagement20261209000000 implements MigrationInterface {
  name = 'OrderManagement20261209000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS oms_customer_orders (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        order_number VARCHAR(40) NOT NULL,
        customer_id VARCHAR(64),
        customer_name VARCHAR(240) NOT NULL,
        channel VARCHAR(20) NOT NULL DEFAULT 'sales'
          CHECK (channel IN ('portal','sales','api','partner','mobile')),
        status VARCHAR(24) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','submitted','confirmed','allocated','picking','packed','shipped','delivered','invoiced','closed','on_hold','cancelled')),
        priority VARCHAR(16) NOT NULL DEFAULT 'standard'
          CHECK (priority IN ('standard','expedited','critical')),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        order_date DATE,
        requested_delivery_date DATE,
        promised_delivery_date DATE,
        subtotal NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
        discount_total NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (discount_total >= 0),
        tax_total NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (tax_total >= 0),
        shipping_total NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (shipping_total >= 0),
        grand_total NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (grand_total >= 0),
        payment_terms VARCHAR(60) NOT NULL DEFAULT 'advance',
        incoterms VARCHAR(20),
        shipping_method VARCHAR(40),
        shipping_address TEXT,
        notes TEXT,
        customer_reference VARCHAR(80),
        owner_user_id UUID,
        created_by UUID,
        cancellation_reason TEXT,
        invoice_number VARCHAR(80),
        submitted_at TIMESTAMPTZ,
        confirmed_at TIMESTAMPTZ,
        shipped_at TIMESTAMPTZ,
        delivered_at TIMESTAMPTZ,
        invoiced_at TIMESTAMPTZ,
        closed_at TIMESTAMPTZ,
        cancelled_at TIMESTAMPTZ,
        version INT NOT NULL DEFAULT 1,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_oms_customer_orders_number" ON oms_customer_orders (organization_id, order_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_oms_customer_orders_org_status" ON oms_customer_orders (organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_oms_customer_orders_customer" ON oms_customer_orders (organization_id, customer_id, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS oms_order_lines (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        order_id UUID NOT NULL REFERENCES oms_customer_orders(id) ON DELETE CASCADE,
        line_number INT NOT NULL DEFAULT 1,
        product_id UUID,
        sku VARCHAR(100) NOT NULL,
        description VARCHAR(300) NOT NULL,
        quantity NUMERIC(18,3) NOT NULL CHECK (quantity > 0),
        uom VARCHAR(20) NOT NULL DEFAULT 'unit',
        unit_price NUMERIC(18,2) NOT NULL DEFAULT 0,
        discount_percent NUMERIC(6,2) NOT NULL DEFAULT 0,
        tax_percent NUMERIC(6,2) NOT NULL DEFAULT 0,
        line_total NUMERIC(18,2) NOT NULL DEFAULT 0,
        quantity_allocated NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (quantity_allocated >= 0),
        quantity_shipped NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (quantity_shipped >= 0),
        quantity_invoiced NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (quantity_invoiced >= 0),
        quantity_returned NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (quantity_returned >= 0),
        status VARCHAR(24) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','allocated','partially_shipped','shipped','delivered','invoiced','closed','cancelled')),
        warehouse_id UUID,
        required_delivery_date DATE,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_oms_order_lines_order" ON oms_order_lines (organization_id, order_id)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_oms_order_lines_number" ON oms_order_lines (order_id, line_number)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS oms_order_allocations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        order_id UUID NOT NULL REFERENCES oms_customer_orders(id) ON DELETE CASCADE,
        order_line_id UUID NOT NULL REFERENCES oms_order_lines(id) ON DELETE CASCADE,
        inventory_item_id UUID,
        warehouse_id UUID,
        quantity NUMERIC(18,3) NOT NULL CHECK (quantity > 0),
        quantity_shipped NUMERIC(18,3) NOT NULL DEFAULT 0,
        status VARCHAR(24) NOT NULL DEFAULT 'reserved'
          CHECK (status IN ('reserved','picked','shipped','released','cancelled')),
        reference VARCHAR(120) NOT NULL,
        created_by UUID,
        released_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_oms_order_allocations_order" ON oms_order_allocations (organization_id, order_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_oms_order_allocations_line" ON oms_order_allocations (organization_id, order_line_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS oms_order_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        order_id UUID NOT NULL REFERENCES oms_customer_orders(id) ON DELETE CASCADE,
        order_line_id UUID,
        event_type VARCHAR(48) NOT NULL,
        from_status VARCHAR(24),
        to_status VARCHAR(24),
        actor_user_id UUID,
        note TEXT,
        metadata TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_oms_order_events_order" ON oms_order_events (organization_id, order_id, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS oms_fulfilment_waves (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        wave_number VARCHAR(40) NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'planned'
          CHECK (status IN ('planned','released','picking','picked','packed','shipped','closed','cancelled')),
        warehouse_id UUID,
        picker_user_id UUID,
        order_count INT NOT NULL DEFAULT 0,
        total_quantity NUMERIC(18,3) NOT NULL DEFAULT 0,
        planned_pick_date DATE,
        shipped_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_oms_fulfilment_waves_number" ON oms_fulfilment_waves (organization_id, wave_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_oms_fulfilment_waves_org_status" ON oms_fulfilment_waves (organization_id, status, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS oms_wave_orders (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        wave_id UUID NOT NULL REFERENCES oms_fulfilment_waves(id) ON DELETE CASCADE,
        order_id UUID NOT NULL REFERENCES oms_customer_orders(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_oms_wave_orders_pair" ON oms_wave_orders (organization_id, wave_id, order_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS oms_customer_returns (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        return_number VARCHAR(40) NOT NULL,
        order_id UUID NOT NULL REFERENCES oms_customer_orders(id) ON DELETE CASCADE,
        order_line_id UUID REFERENCES oms_order_lines(id) ON DELETE SET NULL,
        customer_id VARCHAR(64),
        customer_name VARCHAR(240) NOT NULL,
        reason_code VARCHAR(40) NOT NULL DEFAULT 'other'
          CHECK (reason_code IN ('damaged','wrong_item','late_delivery','quality_defect','not_required','other')),
        reason_detail TEXT,
        disposition VARCHAR(24) NOT NULL DEFAULT 'pending'
          CHECK (disposition IN ('pending','refund','replace','repair','return_to_stock','reject')),
        status VARCHAR(24) NOT NULL DEFAULT 'requested'
          CHECK (status IN ('requested','authorized','in_transit','received','inspected','closed','rejected','cancelled')),
        quantity NUMERIC(18,3) NOT NULL CHECK (quantity > 0),
        refund_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        restock_quantity NUMERIC(18,3) NOT NULL DEFAULT 0,
        inspection_result VARCHAR(24),
        notes TEXT,
        requested_by UUID,
        authorized_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_oms_customer_returns_number" ON oms_customer_returns (organization_id, return_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_oms_customer_returns_org_status" ON oms_customer_returns (organization_id, status, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS oms_credit_profiles (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        customer_id VARCHAR(64) NOT NULL,
        customer_name VARCHAR(240) NOT NULL,
        credit_limit NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        payment_terms_days INT NOT NULL DEFAULT 30 CHECK (payment_terms_days BETWEEN 0 AND 365),
        current_exposure NUMERIC(18,2) NOT NULL DEFAULT 0,
        overdue_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        status VARCHAR(16) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','on_hold','blocked')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_oms_credit_profiles_customer" ON oms_credit_profiles (organization_id, customer_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS oms_credit_profiles`);
    await runner.query(`DROP TABLE IF EXISTS oms_customer_returns`);
    await runner.query(`DROP TABLE IF EXISTS oms_wave_orders`);
    await runner.query(`DROP TABLE IF EXISTS oms_fulfilment_waves`);
    await runner.query(`DROP TABLE IF EXISTS oms_order_events`);
    await runner.query(`DROP TABLE IF EXISTS oms_order_allocations`);
    await runner.query(`DROP TABLE IF EXISTS oms_order_lines`);
    await runner.query(`DROP TABLE IF EXISTS oms_customer_orders`);
  }
}
