import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReceiptLotAllocations20261227100000 implements MigrationInterface {
  name = 'ReceiptLotAllocations20261227100000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS inbound_receipt_lot_allocations (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      receipt_id uuid NOT NULL CONSTRAINT "FK_receipt_lot_receipt" REFERENCES inventory_inbound_receipts(id),
      lot_id uuid NOT NULL CONSTRAINT "FK_receipt_lot_lot" REFERENCES inventory_lots(id), client_request_id uuid NOT NULL,
      request_fingerprint varchar(64) NOT NULL, quantity numeric(12,4) NOT NULL,
      reason text NOT NULL, allocated_by uuid NOT NULL, created_at timestamp NOT NULL DEFAULT now(),
      revoked_at timestamp, revoked_by uuid, revoke_reason text,
      CONSTRAINT "CHK_receipt_lot_allocation" CHECK (quantity > 0 AND
        ((revoked_at IS NULL AND revoked_by IS NULL AND revoke_reason IS NULL) OR
         (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND revoke_reason IS NOT NULL)))
    )`);
    // The baseline schema may already have created the entity table.
    await runner.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_receipt_lot_receipt'
        AND conrelid = 'inbound_receipt_lot_allocations'::regclass) THEN
        ALTER TABLE inbound_receipt_lot_allocations ADD CONSTRAINT "FK_receipt_lot_receipt"
          FOREIGN KEY (receipt_id) REFERENCES inventory_inbound_receipts(id);
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_receipt_lot_lot'
        AND conrelid = 'inbound_receipt_lot_allocations'::regclass) THEN
        ALTER TABLE inbound_receipt_lot_allocations ADD CONSTRAINT "FK_receipt_lot_lot"
          FOREIGN KEY (lot_id) REFERENCES inventory_lots(id);
      END IF;
    END $$`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_receipt_lot_request" ON inbound_receipt_lot_allocations (organization_id, client_request_id)');
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_receipt_lot_active" ON inbound_receipt_lot_allocations (organization_id, receipt_id) WHERE revoked_at IS NULL');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_receipt_lot_history" ON inbound_receipt_lot_allocations (organization_id, receipt_id, created_at)');
    const [{ schema }] = await runner.query('SELECT current_schema() AS schema');
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_receipt_lot_allocation() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE accepted numeric; original_lot uuid; target_item uuid; lot_item varchar; lot_qty numeric;
        on_hand numeric; tracked numeric;
      BEGIN
        IF TG_OP = 'DELETE' THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Allocation history cannot be deleted';
        END IF;
        SELECT r.accepted_quantity, r.lot_id, p.item_id INTO accepted, original_lot, target_item
          FROM ${ns}.inventory_inbound_receipts r JOIN ${ns}.inventory_inbound_plans p
          ON p.id = r.plan_id AND p.organization_id = r.organization_id
          WHERE r.id = NEW.receipt_id AND r.organization_id = NEW.organization_id FOR UPDATE OF r;
        IF NOT FOUND OR original_lot IS NOT NULL OR accepted <> NEW.quantity THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'An untracked receipt with matching quantity is required';
        END IF;
        SELECT quantity_on_hand INTO on_hand FROM ${ns}.inventory_items WHERE id = target_item FOR UPDATE;
        SELECT item_id, quantity INTO lot_item, lot_qty FROM ${ns}.inventory_lots WHERE id = NEW.lot_id FOR UPDATE;
        IF NOT FOUND OR lot_item <> target_item::text OR lot_qty <> NEW.quantity THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Allocated lot must match the receipt item and quantity';
        END IF;
        IF EXISTS (SELECT 1 FROM ${ns}.inbound_rma_returns WHERE organization_id = NEW.organization_id
          AND receipt_id = NEW.receipt_id AND status NOT IN ('cancelled', 'recovered')) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Resolve active receipt returns first';
        END IF;
        IF TG_OP = 'UPDATE' THEN
          IF OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL OR
            NEW.id IS DISTINCT FROM OLD.id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id OR
            NEW.receipt_id IS DISTINCT FROM OLD.receipt_id OR NEW.lot_id IS DISTINCT FROM OLD.lot_id OR
            NEW.client_request_id IS DISTINCT FROM OLD.client_request_id OR NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint OR
            NEW.quantity IS DISTINCT FROM OLD.quantity OR NEW.reason IS DISTINCT FROM OLD.reason OR
            NEW.allocated_by IS DISTINCT FROM OLD.allocated_by OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Allocation history is immutable except for revocation';
          END IF;
          UPDATE ${ns}.inventory_lots SET quantity = 0 WHERE id = NEW.lot_id;
        ELSE
          SELECT COALESCE(SUM(quantity), 0) INTO tracked FROM ${ns}.inventory_lots WHERE item_id::text = target_item::text;
          IF NEW.revoked_at IS NOT NULL OR tracked > on_hand THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Allocation exceeds existing stock';
          END IF;
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_allocated_receipt_return() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE allocated_lot uuid;
      BEGIN
        IF NEW.status IN ('cancelled', 'recovered') THEN RETURN NEW; END IF;
        PERFORM 1 FROM ${ns}.inventory_inbound_receipts
          WHERE id = NEW.receipt_id AND organization_id = NEW.organization_id FOR UPDATE;
        SELECT lot_id INTO allocated_lot FROM ${ns}.inbound_receipt_lot_allocations
          WHERE organization_id = NEW.organization_id AND receipt_id = NEW.receipt_id AND revoked_at IS NULL;
        IF FOUND AND NEW.lot_id IS DISTINCT FROM allocated_lot THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Return must use the allocated receipt lot';
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`DROP TRIGGER IF EXISTS "TRG_receipt_lot_allocation" ON ${ns}.inbound_receipt_lot_allocations`);
    await runner.query(`CREATE TRIGGER "TRG_receipt_lot_allocation" BEFORE INSERT OR UPDATE OR DELETE ON ${ns}.inbound_receipt_lot_allocations
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_receipt_lot_allocation()`);
    await runner.query(`DROP TRIGGER IF EXISTS "TRG_allocated_receipt_return" ON ${ns}.inbound_rma_returns`);
    await runner.query(`CREATE TRIGGER "TRG_allocated_receipt_return" BEFORE INSERT OR UPDATE OF receipt_id, organization_id, lot_id, status ON ${ns}.inbound_rma_returns
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_allocated_receipt_return()`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM inbound_receipt_lot_allocations');
    if (Number(count)) throw new Error('Receipt lot allocation evidence cannot be removed by rollback');
    await runner.query('DROP TRIGGER IF EXISTS "TRG_allocated_receipt_return" ON inbound_rma_returns');
    await runner.query('DROP TABLE IF EXISTS inbound_receipt_lot_allocations');
    await runner.query('DROP FUNCTION IF EXISTS guard_allocated_receipt_return()');
    await runner.query('DROP FUNCTION IF EXISTS guard_receipt_lot_allocation()');
  }
}
