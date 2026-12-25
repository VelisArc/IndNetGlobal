import { MigrationInterface, QueryRunner } from 'typeorm';

export class InboundReturnsAndDunning20261225180000 implements MigrationInterface {
  name = 'InboundReturnsAndDunning20261225180000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS inbound_rma_returns (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      return_number varchar(100) NOT NULL,
      plan_id uuid NOT NULL REFERENCES inventory_inbound_plans(id),
      receipt_id uuid NOT NULL REFERENCES inventory_inbound_receipts(id),
      purchase_order_id uuid,
      order_line_id uuid,
      po_number varchar(100),
      warehouse_id uuid NOT NULL,
      warehouse_name varchar(300) NOT NULL,
      item_id uuid NOT NULL,
      sku varchar(100) NOT NULL,
      item_name varchar(300) NOT NULL,
      unit varchar(50),
      supplier_name varchar(300) NOT NULL DEFAULT '',
      client_request_id uuid NOT NULL,
      request_fingerprint varchar(64) NOT NULL,
      return_type varchar(30) NOT NULL DEFAULT 'supplier_return',
      returned_quantity numeric(12,4) NOT NULL CONSTRAINT "CHK_inbound_rma_return_quantity" CHECK (returned_quantity > 0),
      reopen_commitment boolean NOT NULL DEFAULT false,
      reason_category varchar(40) NOT NULL DEFAULT 'quality_failure',
      reason_notes text NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'requested',
      carrier varchar(150) NOT NULL DEFAULT '',
      tracking_reference varchar(200) NOT NULL DEFAULT '',
      supplier_rma_reference varchar(200) NOT NULL DEFAULT '',
      expected_resolution_date date,
      dispatched_at timestamp,
      acknowledged_at timestamp,
      closed_at timestamp,
      cancellation_reason text,
      credit_status varchar(20) NOT NULL DEFAULT 'none',
      credit_amount numeric(15,2),
      credit_currency varchar(3),
      credit_note_invoice_id uuid,
      movement_id uuid,
      reverse_movement_id uuid,
      lot_id uuid,
      stock_reversed boolean NOT NULL DEFAULT true,
      requested_by uuid NOT NULL,
      requester_name varchar(200) NOT NULL,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);

    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inbound_rma_return_number" ON inbound_rma_returns (organization_id, return_number)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inbound_rma_return_request" ON inbound_rma_returns (organization_id, client_request_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_rma_return_receipt" ON inbound_rma_returns (organization_id, receipt_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_rma_return_plan" ON inbound_rma_returns (organization_id, plan_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_rma_return_po" ON inbound_rma_returns (organization_id, purchase_order_id, order_line_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_rma_return_status_due" ON inbound_rma_returns (organization_id, status, expected_resolution_date)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS inbound_rma_return_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      return_id uuid NOT NULL REFERENCES inbound_rma_returns(id),
      actor_id uuid NOT NULL,
      actor_name varchar(200) NOT NULL,
      kind varchar(30) NOT NULL,
      message text NOT NULL,
      metadata text,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_rma_return_event_timeline" ON inbound_rma_return_events (organization_id, return_id, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS payment_dunning_history (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      run_id uuid NOT NULL,
      invoice_id uuid NOT NULL,
      invoice_number varchar(100) NOT NULL,
      supplier_name varchar(300),
      level varchar(30) NOT NULL,
      days_overdue integer NOT NULL,
      amount_remaining numeric(15,2) NOT NULL,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      notified_count integer NOT NULL DEFAULT 0,
      triggered_by uuid,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_payment_dunning_hist_org_created" ON payment_dunning_history (organization_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_payment_dunning_hist_invoice" ON payment_dunning_history (organization_id, invoice_id)`,
    );

    const [{ schema }] = await runner.query(
      'SELECT current_schema() AS schema',
    );
    const ns = `"${String(schema).replace(/"/g, '""')}"`;

    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_inbound_rma_return_quantity() RETURNS trigger LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE receipt_accepted numeric;
      DECLARE other_returned numeric;
      BEGIN
        IF NEW.status = 'cancelled' THEN
          RETURN NEW;
        END IF;
        SELECT accepted_quantity INTO receipt_accepted FROM ${ns}.inventory_inbound_receipts WHERE id = NEW.receipt_id AND organization_id = NEW.organization_id;
        IF receipt_accepted IS NULL THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Referenced receipt does not exist in this workspace';
        END IF;
        SELECT COALESCE(SUM(returned_quantity), 0) INTO other_returned FROM ${ns}.inbound_rma_returns WHERE receipt_id = NEW.receipt_id AND organization_id = NEW.organization_id AND status <> 'cancelled' AND id IS DISTINCT FROM NEW.id;
        IF other_returned + NEW.returned_quantity > receipt_accepted THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Cumulative returned quantity cannot exceed accepted receipt quantity';
        END IF;
        RETURN NEW;
      END $$`);

    // Only attach triggers to tables physically present in the active schema.
    const tables = await runner.query(
      "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = $1 AND tablename IN ('inventory_inbound_receipts', 'inbound_rma_returns')",
      [schema],
    );
    if (
      tables.some((row) => row.tablename === 'inventory_inbound_receipts') &&
      tables.some((row) => row.tablename === 'inbound_rma_returns')
    ) {
      await runner.query(
        `DROP TRIGGER IF EXISTS "TRG_inbound_rma_return_quantity" ON ${ns}.inbound_rma_returns`,
      );
      await runner.query(
        `CREATE TRIGGER "TRG_inbound_rma_return_quantity" BEFORE INSERT OR UPDATE OF returned_quantity, status ON ${ns}.inbound_rma_returns FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_inbound_rma_return_quantity()`,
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
      "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = $1 AND tablename = 'inbound_rma_returns'",
      [schema],
    );
    if (tables.some((row) => row.tablename === 'inbound_rma_returns')) {
      await runner.query(
        `DROP TRIGGER IF EXISTS "TRG_inbound_rma_return_quantity" ON ${ns}.inbound_rma_returns`,
      );
    }
    await runner.query(
      `DROP FUNCTION IF EXISTS ${ns}.guard_inbound_rma_return_quantity()`,
    );
    await runner.query('DROP TABLE IF EXISTS inbound_rma_return_events');
    await runner.query('DROP TABLE IF EXISTS inbound_rma_returns');
    await runner.query('DROP TABLE IF EXISTS payment_dunning_history');
  }
}
