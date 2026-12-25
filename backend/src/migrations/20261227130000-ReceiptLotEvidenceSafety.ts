import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReceiptLotEvidenceSafety20261227130000 implements MigrationInterface {
  name = 'ReceiptLotEvidenceSafety20261227130000';

  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ schema }] = await runner.query(
      'SELECT current_schema() AS schema',
    );
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_unreserved_receipt_lot() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE item_key uuid; on_hand numeric; reserved numeric; tracked numeric; minimum numeric;
      BEGIN
        SELECT p.item_id INTO item_key FROM inventory_inbound_receipts r
          JOIN inventory_inbound_plans p ON p.id = r.plan_id AND p.organization_id = r.organization_id
          WHERE r.id = NEW.receipt_id AND r.organization_id = NEW.organization_id FOR UPDATE OF r;
        IF NOT FOUND THEN RAISE EXCEPTION 'Receipt not found'; END IF;
        SELECT quantity_on_hand, quantity_reserved INTO on_hand, reserved FROM inventory_items
          WHERE id = item_key FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Inventory item not found'; END IF;
        SELECT COALESCE(SUM(quantity), 0), COALESCE(MIN(quantity), 0) INTO tracked, minimum
          FROM inventory_lots WHERE item_id::text = item_key::text;
        -- The new lot is already present in this transaction.
        IF minimum < 0 OR tracked + reserved > on_hand THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Insufficient untracked unreserved stock';
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_receipt_lot_source() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      BEGIN
        IF EXISTS (SELECT 1 FROM inbound_receipt_lot_allocations WHERE receipt_id = OLD.id) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Allocated receipt evidence is immutable';
        END IF;
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_receipt_lot_identity() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      BEGIN
        IF (NEW.item_id IS DISTINCT FROM OLD.item_id OR NEW.lot_number IS DISTINCT FROM OLD.lot_number OR
          NEW.batch_number IS DISTINCT FROM OLD.batch_number OR
          NEW.manufacturing_date IS DISTINCT FROM OLD.manufacturing_date OR NEW.expiry_date IS DISTINCT FROM OLD.expiry_date)
          AND EXISTS (SELECT 1 FROM inbound_receipt_lot_allocations WHERE lot_id = OLD.id) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Allocated lot identity is immutable';
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(
      `DROP TRIGGER IF EXISTS "TRG_receipt_lot_unreserved" ON inbound_receipt_lot_allocations`,
    );
    await runner.query(`CREATE TRIGGER "TRG_receipt_lot_unreserved" BEFORE INSERT ON inbound_receipt_lot_allocations
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_unreserved_receipt_lot()`);
    await runner.query(
      `DROP TRIGGER IF EXISTS "TRG_receipt_lot_source" ON inventory_inbound_receipts`,
    );
    await runner.query(`CREATE TRIGGER "TRG_receipt_lot_source" BEFORE UPDATE OR DELETE ON inventory_inbound_receipts
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_receipt_lot_source()`);
    await runner.query(
      `DROP TRIGGER IF EXISTS "TRG_receipt_lot_identity" ON inventory_lots`,
    );
    await runner.query(`CREATE TRIGGER "TRG_receipt_lot_identity" BEFORE UPDATE ON inventory_lots
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_receipt_lot_identity()`);
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(
      'DROP TRIGGER IF EXISTS "TRG_receipt_lot_identity" ON inventory_lots',
    );
    await runner.query(
      'DROP TRIGGER IF EXISTS "TRG_receipt_lot_source" ON inventory_inbound_receipts',
    );
    await runner.query(
      'DROP TRIGGER IF EXISTS "TRG_receipt_lot_unreserved" ON inbound_receipt_lot_allocations',
    );
    await runner.query('DROP FUNCTION IF EXISTS guard_receipt_lot_identity()');
    await runner.query('DROP FUNCTION IF EXISTS guard_receipt_lot_source()');
    await runner.query(
      'DROP FUNCTION IF EXISTS guard_unreserved_receipt_lot()',
    );
  }
}
