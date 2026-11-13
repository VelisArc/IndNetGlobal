import { MigrationInterface, QueryRunner } from 'typeorm';
export class InboundReceiving20261113180000 implements MigrationInterface {
  name = 'InboundReceiving20261113180000';
  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS inventory_inbound_plans (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      warehouse_id uuid NOT NULL, warehouse_name varchar(300) NOT NULL, item_id uuid NOT NULL,
      sku varchar(100) NOT NULL, item_name varchar(300) NOT NULL, unit varchar(50),
      reference varchar(200) NOT NULL, supplier_name varchar(300) NOT NULL DEFAULT '',
      purchase_order_id uuid, order_line_id uuid, po_number varchar(100),
      expected_quantity numeric(12,4) NOT NULL CHECK(expected_quantity > 0),
      accepted_quantity numeric(12,4) NOT NULL DEFAULT 0 CHECK(accepted_quantity >= 0 AND accepted_quantity <= expected_quantity),
      rejected_quantity numeric(12,4) NOT NULL DEFAULT 0 CHECK(rejected_quantity >= 0),
      expected_date date NOT NULL, notes text NOT NULL DEFAULT '', status varchar(20) NOT NULL DEFAULT 'expected',
      created_by uuid NOT NULL, completed_at timestamp, cancellation_reason text, version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_workspace_due" ON inventory_inbound_plans (organization_id, status, expected_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_item" ON inventory_inbound_plans (item_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_order_line" ON inventory_inbound_plans (order_line_id, status)`,
    );
    await runner.query(`CREATE TABLE IF NOT EXISTS inventory_inbound_receipts (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      plan_id uuid NOT NULL REFERENCES inventory_inbound_plans(id), client_request_id uuid NOT NULL, request_fingerprint varchar(64) NOT NULL,
      accepted_quantity numeric(12,4) NOT NULL CHECK(accepted_quantity >= 0), rejected_quantity numeric(12,4) NOT NULL CHECK(rejected_quantity >= 0),
      delivery_reference varchar(200) NOT NULL DEFAULT '', notes text NOT NULL DEFAULT '', received_by uuid NOT NULL,
      receiver_name varchar(200) NOT NULL, movement_id uuid, lot_id uuid, lot_details text, created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inbound_receipt_request" ON inventory_inbound_receipts (organization_id, client_request_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_receipt_plan" ON inventory_inbound_receipts (organization_id, plan_id, created_at)`,
    );
    await runner.query(`CREATE TABLE IF NOT EXISTS inventory_inbound_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      plan_id uuid NOT NULL REFERENCES inventory_inbound_plans(id), actor_id uuid NOT NULL,
      actor_name varchar(200) NOT NULL, kind varchar(30) NOT NULL, message text NOT NULL, metadata text,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_event_timeline" ON inventory_inbound_events (organization_id, plan_id, created_at)`,
    );
    const [{ schema }] = await runner.query(
      'SELECT current_schema() AS schema',
    );
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_inbound_inventory() RETURNS trigger LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE required_quantity numeric;
      BEGIN
        IF NEW.version IS NULL OR NEW.version < COALESCE(OLD.version, 0) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Inventory version cannot move backwards';
        END IF;
        IF (NEW.quantity_on_hand IS DISTINCT FROM OLD.quantity_on_hand OR NEW.quantity_reserved IS DISTINCT FROM OLD.quantity_reserved OR NEW.quantity_available IS DISTINCT FROM OLD.quantity_available OR NEW.quantity_on_order IS DISTINCT FROM OLD.quantity_on_order OR NEW.quantity_damaged IS DISTINCT FROM OLD.quantity_damaged OR NEW.is_active IS DISTINCT FROM OLD.is_active) AND NEW.version <= COALESCE(OLD.version, 0) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Stock balance updates require an advanced inventory version';
        END IF;
        SELECT COALESCE(SUM(expected_quantity - accepted_quantity), 0) INTO required_quantity FROM ${ns}.inventory_inbound_plans WHERE item_id = CAST(NEW.id AS uuid) AND status IN ('expected', 'partial');
        IF required_quantity > 0 AND NOT NEW.is_active THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Open incoming commitments prevent item deactivation';
        END IF;
        IF NEW.quantity_on_order < required_quantity THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'On-order stock cannot be below open incoming commitments';
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_inbound_po() RETURNS trigger LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      BEGIN
        IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('received', 'closed', 'cancelled', 'rejected') AND EXISTS(SELECT 1 FROM ${ns}.inventory_inbound_plans WHERE purchase_order_id = CAST(NEW.id AS uuid) AND status IN ('expected', 'partial') AND expected_quantity > accepted_quantity) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Open incoming commitments prevent terminal purchase-order changes';
        END IF;
        RETURN NEW;
      END $$`);
    // Never attach isolated migration checks to production tables found later
    // in search_path. Only tables physically present in this schema qualify.
    const tables = await runner.query(
      "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = $1 AND tablename IN ('inventory_items', 'procurement_purchase_orders')",
      [schema],
    );
    if (tables.some((row) => row.tablename === 'inventory_items')) {
      await runner.query(
        `DROP TRIGGER IF EXISTS "TRG_inbound_inventory_balance" ON ${ns}.inventory_items`,
      );
      await runner.query(
        `CREATE TRIGGER "TRG_inbound_inventory_balance" BEFORE UPDATE ON ${ns}.inventory_items FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_inbound_inventory()`,
      );
    }
    if (tables.some((row) => row.tablename === 'procurement_purchase_orders')) {
      await runner.query(
        `DROP TRIGGER IF EXISTS "TRG_inbound_po_state" ON ${ns}.procurement_purchase_orders`,
      );
      await runner.query(
        `CREATE TRIGGER "TRG_inbound_po_state" BEFORE UPDATE OF status ON ${ns}.procurement_purchase_orders FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_inbound_po()`,
      );
    }
  }
  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ schema }] = await runner.query(
      'SELECT current_schema() AS schema',
    );
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    const tables = await runner.query(
      "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = $1 AND tablename IN ('inventory_items', 'procurement_purchase_orders')",
      [schema],
    );
    if (tables.some((row) => row.tablename === 'inventory_items'))
      await runner.query(
        `DROP TRIGGER IF EXISTS "TRG_inbound_inventory_balance" ON ${ns}.inventory_items`,
      );
    if (tables.some((row) => row.tablename === 'procurement_purchase_orders'))
      await runner.query(
        `DROP TRIGGER IF EXISTS "TRG_inbound_po_state" ON ${ns}.procurement_purchase_orders`,
      );
    await runner.query(
      `DROP FUNCTION IF EXISTS ${ns}.guard_inbound_inventory()`,
    );
    await runner.query(`DROP FUNCTION IF EXISTS ${ns}.guard_inbound_po()`);
    await runner.query('DROP TABLE IF EXISTS inventory_inbound_events');
    await runner.query('DROP TABLE IF EXISTS inventory_inbound_receipts');
    await runner.query('DROP TABLE IF EXISTS inventory_inbound_plans');
  }
}
