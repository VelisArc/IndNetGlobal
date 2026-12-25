import { MigrationInterface, QueryRunner } from 'typeorm';

export class InventoryLotIssues20261227140000 implements MigrationInterface {
  name = 'InventoryLotIssues20261227140000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS inventory_lot_issues (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), item_id uuid NOT NULL, lot_id uuid NOT NULL,
      client_request_id uuid NOT NULL, request_fingerprint varchar(64) NOT NULL, quantity numeric(12,4) NOT NULL,
      reference varchar(200) NOT NULL, reason text NOT NULL, movement_id uuid NOT NULL, issued_by uuid NOT NULL,
      created_at timestamp NOT NULL DEFAULT now(), reversed_at timestamp, reversed_by uuid,
      reversal_reason text, reversal_movement_id uuid,
      CONSTRAINT "CHK_lot_issue_evidence" CHECK (quantity > 0 AND
        ((reversed_at IS NULL AND reversed_by IS NULL AND reversal_reason IS NULL AND reversal_movement_id IS NULL) OR
         (reversed_at IS NOT NULL AND reversed_by IS NOT NULL AND reversal_reason IS NOT NULL AND reversal_movement_id IS NOT NULL)))
    )`);
    for (const [name, column, table] of [
      ['FK_lot_issue_item', 'item_id', 'inventory_items'], ['FK_lot_issue_lot', 'lot_id', 'inventory_lots'],
      ['FK_lot_issue_movement', 'movement_id', 'inventory_movements'],
      ['FK_lot_issue_reversal', 'reversal_movement_id', 'inventory_movements'],
    ]) {
      await runner.query(`DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${name}' AND conrelid = 'inventory_lot_issues'::regclass) THEN
          ALTER TABLE inventory_lot_issues ADD CONSTRAINT "${name}" FOREIGN KEY (${column}) REFERENCES ${table}(id);
        END IF;
      END $$`);
    }
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_lot_issue_request" ON inventory_lot_issues (item_id, client_request_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_lot_issue_history" ON inventory_lot_issues (item_id, created_at)');
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_lot_issue_movement" ON inventory_lot_issues (movement_id)');
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_lot_issue_reversal" ON inventory_lot_issues (reversal_movement_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_lot_issue_trace" ON inventory_lot_issues (item_id, lot_id, created_at)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_lot_issue_lot" ON inventory_lot_issues (lot_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_lot_item_text" ON inventory_lots ((item_id::text))');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_receipt_lot_trace" ON inventory_inbound_receipts (organization_id, lot_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_allocation_lot_trace" ON inbound_receipt_lot_allocations (organization_id, lot_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_return_lot_trace" ON inbound_rma_returns (organization_id, lot_id)');
    const [{ schema }] = await runner.query('SELECT current_schema() AS schema');
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_lot_issue_history() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE movement uuid; expected_type text; expected_ref text;
      BEGIN
        IF TG_OP = 'DELETE' THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Lot issue history cannot be deleted';
        END IF;
        IF TG_OP = 'UPDATE' THEN
          IF OLD.reversed_at IS NOT NULL OR NEW.reversed_at IS NULL OR
            NEW.id IS DISTINCT FROM OLD.id OR NEW.item_id IS DISTINCT FROM OLD.item_id OR
            NEW.lot_id IS DISTINCT FROM OLD.lot_id OR NEW.client_request_id IS DISTINCT FROM OLD.client_request_id OR
            NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint OR NEW.quantity IS DISTINCT FROM OLD.quantity OR
            NEW.reference IS DISTINCT FROM OLD.reference OR NEW.reason IS DISTINCT FROM OLD.reason OR
            NEW.movement_id IS DISTINCT FROM OLD.movement_id OR NEW.issued_by IS DISTINCT FROM OLD.issued_by OR
            NEW.created_at IS DISTINCT FROM OLD.created_at THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Lot issue history is immutable except for reversal';
          END IF;
          movement := NEW.reversal_movement_id; expected_type := 'in'; expected_ref := 'lot_issue_reversal';
        ELSE
          IF NEW.reversed_at IS NOT NULL THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'New lot issue cannot be reversed';
          END IF;
          movement := NEW.movement_id; expected_type := 'out'; expected_ref := 'lot_issue';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM ${ns}.inventory_lots WHERE id = NEW.lot_id AND item_id::text = NEW.item_id::text) OR
          NOT EXISTS (SELECT 1 FROM ${ns}.inventory_movements WHERE id = movement AND item_id::text = NEW.item_id::text
            AND quantity = NEW.quantity AND movement_type = expected_type AND reference_type = expected_ref) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Matching lot and movement evidence required';
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_tracked_stock_balance() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE tracked numeric; minimum numeric;
      BEGIN
        IF NEW.quantity_on_hand < OLD.quantity_on_hand THEN
          SELECT COALESCE(SUM(quantity), 0), COALESCE(MIN(quantity), 0) INTO tracked, minimum
            FROM ${ns}.inventory_lots WHERE item_id::text = NEW.id::text;
          IF minimum < 0 OR tracked > NEW.quantity_on_hand OR NEW.quantity_reserved > NEW.quantity_on_hand THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Stock reduction would consume tracked lots';
          END IF;
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_issued_lot_identity() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      BEGIN
        IF (NEW.item_id IS DISTINCT FROM OLD.item_id OR NEW.lot_number IS DISTINCT FROM OLD.lot_number OR
          NEW.batch_number IS DISTINCT FROM OLD.batch_number OR NEW.manufacturing_date IS DISTINCT FROM OLD.manufacturing_date OR
          NEW.expiry_date IS DISTINCT FROM OLD.expiry_date) AND
          EXISTS (SELECT 1 FROM ${ns}.inventory_lot_issues WHERE lot_id = OLD.id) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Issued lot identity is immutable';
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_lot_issue_movement() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      BEGIN
        IF EXISTS (SELECT 1 FROM ${ns}.inventory_lot_issues WHERE movement_id = OLD.id OR reversal_movement_id = OLD.id) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Linked lot issue movements are immutable';
        END IF;
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`DROP TRIGGER IF EXISTS "TRG_lot_issue_history" ON ${ns}.inventory_lot_issues`);
    await runner.query(`CREATE TRIGGER "TRG_lot_issue_history" BEFORE INSERT OR UPDATE OR DELETE ON ${ns}.inventory_lot_issues
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_lot_issue_history()`);
    await runner.query(`DROP TRIGGER IF EXISTS "TRG_tracked_stock_balance" ON ${ns}.inventory_items`);
    await runner.query(`CREATE TRIGGER "TRG_tracked_stock_balance" BEFORE UPDATE OF quantity_on_hand ON ${ns}.inventory_items
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_tracked_stock_balance()`);
    await runner.query(`DROP TRIGGER IF EXISTS "TRG_lot_issue_movement" ON ${ns}.inventory_movements`);
    await runner.query(`CREATE TRIGGER "TRG_lot_issue_movement" BEFORE UPDATE OR DELETE ON ${ns}.inventory_movements
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_lot_issue_movement()`);
    await runner.query(`DROP TRIGGER IF EXISTS "TRG_issued_lot_identity" ON ${ns}.inventory_lots`);
    await runner.query(`CREATE TRIGGER "TRG_issued_lot_identity" BEFORE UPDATE ON ${ns}.inventory_lots
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_issued_lot_identity()`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM inventory_lot_issues');
    if (Number(count)) throw new Error('Lot issue evidence cannot be removed by rollback');
    await runner.query('DROP TRIGGER IF EXISTS "TRG_tracked_stock_balance" ON inventory_items');
    await runner.query('DROP TRIGGER IF EXISTS "TRG_lot_issue_movement" ON inventory_movements');
    await runner.query('DROP TRIGGER IF EXISTS "TRG_issued_lot_identity" ON inventory_lots');
    await runner.query('DROP TABLE IF EXISTS inventory_lot_issues');
    await runner.query('DROP INDEX IF EXISTS "IDX_lot_item_text"');
    await runner.query('DROP INDEX IF EXISTS "IDX_receipt_lot_trace"');
    await runner.query('DROP INDEX IF EXISTS "IDX_allocation_lot_trace"');
    await runner.query('DROP INDEX IF EXISTS "IDX_return_lot_trace"');
    await runner.query('DROP FUNCTION IF EXISTS guard_lot_issue_movement()');
    await runner.query('DROP FUNCTION IF EXISTS guard_issued_lot_identity()');
    await runner.query('DROP FUNCTION IF EXISTS guard_lot_issue_history()');
    await runner.query('DROP FUNCTION IF EXISTS guard_tracked_stock_balance()');
  }
}
