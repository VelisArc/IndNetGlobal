import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lot/serial traceability: lots, append-only movement ledger, genealogy
 * links, serial registry and expiry alerts. Additive and reversible.
 */
export class LotTraceability20261218030200 implements MigrationInterface {
  name = 'LotTraceability20261218030200';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lots (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        lot_number varchar(80) NOT NULL,
        product_sku varchar(120) NOT NULL,
        product_name varchar(300) NOT NULL DEFAULT '',
        quantity numeric(18,4) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
        uom varchar(20) NOT NULL DEFAULT 'EA',
        status varchar(16) NOT NULL DEFAULT 'quarantined'
          CHECK (status IN ('quarantined','available','blocked','recalled','expired','consumed')),
        quality_status varchar(12) NOT NULL DEFAULT 'pending'
          CHECK (quality_status IN ('pending','passed','failed')),
        mfg_date date,
        expiry_date date,
        received_date date,
        site_code varchar(120) NOT NULL DEFAULT 'MAIN',
        location varchar(120) NOT NULL DEFAULT '',
        supplier_lot_ref varchar(160) NOT NULL DEFAULT '',
        supplier_id uuid,
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_lot_number ON lots (organization_id, lot_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_lot_sku ON lots (organization_id, product_sku, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_lot_expiry ON lots (organization_id, expiry_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_lot_site ON lots (organization_id, site_code)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lot_movements (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        movement_number varchar(40) NOT NULL,
        lot_id uuid NOT NULL REFERENCES lots(id) ON DELETE CASCADE,
        movement_type varchar(20) NOT NULL
          CHECK (movement_type IN ('receive','adjust_in','adjust_out','consume','transfer','quarantine','release','block','recall')),
        quantity_delta numeric(18,4) NOT NULL DEFAULT 0,
        balance_after numeric(18,4) NOT NULL DEFAULT 0 CHECK (balance_after >= 0),
        from_site varchar(120) NOT NULL DEFAULT '',
        to_site varchar(120) NOT NULL DEFAULT '',
        reference_type varchar(40) NOT NULL DEFAULT '',
        reference_id uuid,
        note text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_lot_movement_number ON lot_movements (organization_id, movement_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_lot_movement_lot ON lot_movements (organization_id, lot_id, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lot_links (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        parent_lot_id uuid NOT NULL,
        child_lot_id uuid NOT NULL,
        link_type varchar(16) NOT NULL CHECK (link_type IN ('split','merge','transform')),
        quantity numeric(18,4) NOT NULL DEFAULT 0 CHECK (quantity > 0),
        reference varchar(80) NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_lot_link ON lot_links (organization_id, parent_lot_id, child_lot_id, link_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_lot_link_child ON lot_links (organization_id, child_lot_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS serial_numbers (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        serial_number varchar(120) NOT NULL,
        lot_id uuid NOT NULL REFERENCES lots(id) ON DELETE CASCADE,
        product_sku varchar(120) NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'in_stock'
          CHECK (status IN ('in_stock','shipped','sold','returned','scrapped')),
        customer_ref varchar(240) NOT NULL DEFAULT '',
        shipment_id uuid,
        notes text NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_serial_number ON serial_numbers (organization_id, serial_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_serial_lot ON serial_numbers (organization_id, lot_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lot_alerts (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        alert_number varchar(40) NOT NULL,
        lot_id uuid NOT NULL REFERENCES lots(id) ON DELETE CASCADE,
        lot_number varchar(80) NOT NULL,
        alert_type varchar(24) NOT NULL
          CHECK (alert_type IN ('expiry_warning','expiry_critical','expired','quarantine','quality_failed','blocked')),
        days_to_expiry integer,
        status varchar(16) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','acknowledged','dismissed','resolved')),
        message text NOT NULL DEFAULT '',
        acknowledged_by uuid,
        acknowledged_at timestamptz,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_lot_alert_lot ON lot_alerts (organization_id, lot_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_lot_alert_org ON lot_alerts (organization_id, status, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS lot_alerts`);
    await runner.query(`DROP TABLE IF EXISTS serial_numbers`);
    await runner.query(`DROP TABLE IF EXISTS lot_links`);
    await runner.query(`DROP TABLE IF EXISTS lot_movements`);
    await runner.query(`DROP TABLE IF EXISTS lots`);
  }
}
