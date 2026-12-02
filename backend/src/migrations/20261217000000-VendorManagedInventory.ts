import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Vendor-managed inventory: agreements, stock pools, consumption events,
 * replenishment signals, period settlements and the append-only stock ledger.
 * Additive only; SQLite uses entity-driven synchronize.
 */
export class VendorManagedInventory20261217000000 implements MigrationInterface {
  name = 'VendorManagedInventory20261217000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS vmi_agreements (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        agreement_code varchar(40) NOT NULL,
        title varchar(240) NOT NULL,
        supplier_id uuid NOT NULL,
        supplier_name varchar(240) NOT NULL DEFAULT '',
        site_code varchar(120) NOT NULL DEFAULT 'MAIN',
        site_name varchar(240) NOT NULL DEFAULT '',
        ownership_model varchar(20) NOT NULL DEFAULT 'consignment'
          CHECK (ownership_model IN ('consignment','vendor_owned','customer_owned')),
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','suspended','terminated')),
        currency varchar(3) NOT NULL DEFAULT 'INR',
        min_stock_qty numeric(18,4) NOT NULL DEFAULT 0,
        max_stock_qty numeric(18,4) NOT NULL DEFAULT 0,
        lead_time_days integer NOT NULL DEFAULT 7 CHECK (lead_time_days >= 0),
        review_cycle_days integer NOT NULL DEFAULT 30 CHECK (review_cycle_days >= 1),
        auto_replenishment boolean NOT NULL DEFAULT false,
        tax_rate_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (tax_rate_pct >= 0 AND tax_rate_pct <= 100),
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_vmi_agreement_limits" CHECK (max_stock_qty >= min_stock_qty)
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_vmi_agreement_code ON vmi_agreements (organization_id, agreement_code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_vmi_agreement_org_status ON vmi_agreements (organization_id, status, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS vmi_stock_pools (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        agreement_id uuid NOT NULL REFERENCES vmi_agreements(id) ON DELETE CASCADE,
        product_sku varchar(120) NOT NULL,
        product_name varchar(300) NOT NULL DEFAULT '',
        site_code varchar(120) NOT NULL DEFAULT 'MAIN',
        status varchar(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked','closed')),
        on_hand_qty numeric(18,4) NOT NULL DEFAULT 0,
        reserved_qty numeric(18,4) NOT NULL DEFAULT 0,
        consumed_qty numeric(18,4) NOT NULL DEFAULT 0,
        unit_cost numeric(18,4) NOT NULL DEFAULT 0,
        currency varchar(3) NOT NULL DEFAULT 'INR',
        last_signal_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_vmi_pool_nonnegative" CHECK (on_hand_qty >= 0 AND reserved_qty >= 0)
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_vmi_pool ON vmi_stock_pools (organization_id, agreement_id, product_sku, site_code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_vmi_pool_org_agreement ON vmi_stock_pools (organization_id, agreement_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS vmi_consumption_events (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        event_number varchar(40) NOT NULL,
        agreement_id uuid NOT NULL,
        pool_id uuid NOT NULL REFERENCES vmi_stock_pools(id) ON DELETE CASCADE,
        product_sku varchar(120) NOT NULL,
        quantity numeric(18,4) NOT NULL CHECK (quantity > 0),
        unit_cost numeric(18,4) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
        line_cost numeric(18,2) NOT NULL DEFAULT 0,
        source_type varchar(24) NOT NULL DEFAULT 'manual'
          CHECK (source_type IN ('production_issue','sales_order','manual','adjustment')),
        source_reference varchar(160) NOT NULL DEFAULT '',
        consumed_on date NOT NULL,
        settled boolean NOT NULL DEFAULT false,
        settlement_id uuid,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_vmi_consumption_number ON vmi_consumption_events (organization_id, event_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_vmi_consumption_pool_date ON vmi_consumption_events (organization_id, pool_id, consumed_on)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_vmi_consumption_settlement ON vmi_consumption_events (organization_id, settlement_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS vmi_replenishment_signals (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        signal_number varchar(40) NOT NULL,
        agreement_id uuid NOT NULL,
        pool_id uuid NOT NULL REFERENCES vmi_stock_pools(id) ON DELETE CASCADE,
        product_sku varchar(120) NOT NULL,
        suggested_qty numeric(18,4) NOT NULL CHECK (suggested_qty > 0),
        available_qty numeric(18,4) NOT NULL DEFAULT 0,
        target_qty numeric(18,4) NOT NULL DEFAULT 0,
        velocity_per_day numeric(18,4) NOT NULL DEFAULT 0,
        days_of_cover numeric(18,4) NOT NULL DEFAULT 0,
        reason varchar(24) NOT NULL DEFAULT 'below_min'
          CHECK (reason IN ('below_min','projected_shortage','manual','cycle_review')),
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','sent','acknowledged','fulfilled','cancelled')),
        po_reference varchar(160) NOT NULL DEFAULT '',
        notes text NOT NULL DEFAULT '',
        sent_at timestamp without time zone,
        fulfilled_at timestamp without time zone,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_vmi_signal_number ON vmi_replenishment_signals (organization_id, signal_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_vmi_signal_org_status ON vmi_replenishment_signals (organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_vmi_signal_pool ON vmi_replenishment_signals (organization_id, pool_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS vmi_settlements (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        settlement_number varchar(40) NOT NULL,
        agreement_id uuid NOT NULL REFERENCES vmi_agreements(id) ON DELETE CASCADE,
        period_start date NOT NULL,
        period_end date NOT NULL,
        consumed_qty numeric(18,4) NOT NULL CHECK (consumed_qty > 0),
        gross_amount numeric(18,2) NOT NULL DEFAULT 0,
        tax_amount numeric(18,2) NOT NULL DEFAULT 0,
        total_amount numeric(18,2) NOT NULL DEFAULT 0,
        currency varchar(3) NOT NULL DEFAULT 'INR',
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','approved','paid','disputed')),
        notes text NOT NULL DEFAULT '',
        approved_by uuid,
        approved_at timestamp without time zone,
        paid_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_vmi_settlement_period ON vmi_settlements (organization_id, agreement_id, period_start)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_vmi_settlement_org_status ON vmi_settlements (organization_id, status, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS vmi_stock_movements (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        movement_number varchar(40) NOT NULL,
        agreement_id uuid NOT NULL,
        pool_id uuid NOT NULL REFERENCES vmi_stock_pools(id) ON DELETE CASCADE,
        movement_type varchar(24) NOT NULL
          CHECK (movement_type IN ('stock_in','consumption','adjustment','ownership_transfer','return')),
        quantity numeric(18,4) NOT NULL,
        unit_cost numeric(18,4) NOT NULL DEFAULT 0,
        balance_after numeric(18,4) NOT NULL DEFAULT 0,
        reference varchar(160) NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_vmi_movement_number ON vmi_stock_movements (organization_id, movement_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_vmi_movement_pool ON vmi_stock_movements (organization_id, pool_id, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'vmi_stock_movements',
      'vmi_settlements',
      'vmi_replenishment_signals',
      'vmi_consumption_events',
      'vmi_stock_pools',
      'vmi_agreements',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
