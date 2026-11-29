import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Controlled supplier returns against immutable inbound receipts.
 *
 * The application enforces the lifecycle and stock safety. The trigger below
 * additionally prevents any writer (including an older application release or
 * an operator script) from committing more returned units than the receipt
 * accepted. It is intentionally additive: rollback drops only the new table,
 * function and trigger.
 */
export class SupplierReturns20261129120000 implements MigrationInterface {
  name = 'SupplierReturns20261129120000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS inventory_inbound_returns (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      plan_id uuid NOT NULL REFERENCES inventory_inbound_plans(id),
      receipt_id uuid NOT NULL REFERENCES inventory_inbound_receipts(id),
      purchase_order_id uuid,
      order_line_id uuid,
      item_id uuid NOT NULL,
      warehouse_id uuid NOT NULL,
      lot_id uuid,
      sku varchar(100) NOT NULL,
      item_name varchar(300) NOT NULL,
      unit varchar(50),
      reference varchar(200) NOT NULL,
      quantity numeric(12,4) NOT NULL,
      reason varchar(30) NOT NULL,
      disposition varchar(20) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'pending',
      notes text NOT NULL DEFAULT '',
      resolution_notes text NOT NULL DEFAULT '',
      requested_by uuid NOT NULL,
      requester_name varchar(200) NOT NULL,
      approved_by uuid,
      approver_name varchar(200),
      approved_at timestamp,
      completed_by uuid,
      completer_name varchar(200),
      completed_at timestamp,
      cancelled_by uuid,
      canceller_name varchar(200),
      cancelled_at timestamp,
      movement_id uuid,
      client_request_id uuid NOT NULL,
      request_fingerprint varchar(64) NOT NULL,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_inbound_return_quantity" CHECK (quantity > 0),
      CONSTRAINT "CHK_inbound_return_status" CHECK (status IN ('pending','approved','completed','cancelled')),
      CONSTRAINT "CHK_inbound_return_reason" CHECK (reason IN ('quality','damaged','wrong_item','expired','over_delivery','other')),
      CONSTRAINT "CHK_inbound_return_disposition" CHECK (disposition IN ('replacement','credit','scrap'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inbound_return_request" ON inventory_inbound_returns (organization_id, client_request_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_return_plan" ON inventory_inbound_returns (organization_id, plan_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_return_receipt" ON inventory_inbound_returns (organization_id, receipt_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_return_workspace_status" ON inventory_inbound_returns (organization_id, status, created_at)`,
    );
    const [{ schema }] = await runner.query(
      'SELECT current_schema() AS schema',
    );
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_inbound_return() RETURNS trigger LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE accepted numeric; committed numeric;
      BEGIN
        IF NEW.status = 'cancelled' THEN
          RETURN NEW;
        END IF;
        SELECT accepted_quantity INTO accepted
          FROM ${ns}.inventory_inbound_receipts
          WHERE id = NEW.receipt_id AND organization_id = NEW.organization_id;
        IF accepted IS NULL THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Supplier return receipt does not belong to this workspace';
        END IF;
        SELECT COALESCE(SUM(quantity), 0) INTO committed
          FROM ${ns}.inventory_inbound_returns
          WHERE organization_id = NEW.organization_id
            AND receipt_id = NEW.receipt_id
            AND status <> 'cancelled'
            AND (TG_OP = 'INSERT' OR id <> NEW.id);
        IF committed + NEW.quantity > accepted THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Supplier returns exceed the accepted quantity on this receipt';
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(
      `DROP TRIGGER IF EXISTS "TRG_inbound_return_quantity" ON ${ns}.inventory_inbound_returns`,
    );
    await runner.query(
      `CREATE TRIGGER "TRG_inbound_return_quantity" BEFORE INSERT OR UPDATE OF quantity, status ON ${ns}.inventory_inbound_returns FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_inbound_return()`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ schema }] = await runner.query(
      'SELECT current_schema() AS schema',
    );
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    await runner.query(
      `DROP TRIGGER IF EXISTS "TRG_inbound_return_quantity" ON ${ns}.inventory_inbound_returns`,
    );
    await runner.query(`DROP FUNCTION IF EXISTS ${ns}.guard_inbound_return()`);
    await runner.query('DROP TABLE IF EXISTS inventory_inbound_returns');
  }
}
