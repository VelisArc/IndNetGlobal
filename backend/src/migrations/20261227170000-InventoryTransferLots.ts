import { MigrationInterface, QueryRunner } from 'typeorm';

export class InventoryTransferLots20261227170000 implements MigrationInterface {
  name = 'InventoryTransferLots20261227170000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS inventory_transfer_lots (
      movement_id uuid PRIMARY KEY, source_lot_id uuid NOT NULL, destination_lot_id uuid,
      lot_number varchar(100) NOT NULL, batch_number varchar(100), manufacturing_date timestamp,
      expiry_date timestamp, quantity numeric(12,4) NOT NULL, created_at timestamp NOT NULL DEFAULT now(), received_at timestamp,
      CONSTRAINT "CHK_transfer_lot_received" CHECK (quantity > 0 AND
        ((destination_lot_id IS NULL AND received_at IS NULL) OR (destination_lot_id IS NOT NULL AND received_at IS NOT NULL)))
    )`);
    for (const [name, column, table] of [
      ['FK_transfer_lot_movement', 'movement_id', 'inventory_movements'],
      ['FK_transfer_lot_source', 'source_lot_id', 'inventory_lots'],
      ['FK_transfer_lot_destination', 'destination_lot_id', 'inventory_lots'],
    ]) {
      await runner.query(`DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${name}' AND conrelid = 'inventory_transfer_lots'::regclass) THEN
          ALTER TABLE inventory_transfer_lots ADD CONSTRAINT "${name}" FOREIGN KEY (${column}) REFERENCES ${table}(id);
        END IF;
      END $$`);
    }
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_transfer_lot_source" ON inventory_transfer_lots (source_lot_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_transfer_lot_destination" ON inventory_transfer_lots (destination_lot_id)');
    const [{ schema }] = await runner.query('SELECT current_schema() AS schema');
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_transfer_lot_evidence() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE m_item text; m_qty numeric; m_destination text; m_warehouse text; source_item text;
        source_warehouse text; source_sku text; dest_warehouse text; dest_sku text;
      BEGIN
        IF TG_OP = 'DELETE' THEN RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Transfer lot evidence cannot be deleted'; END IF;
        SELECT item_id::text, quantity, destination_warehouse_id::text, warehouse_id::text
          INTO m_item, m_qty, m_destination, m_warehouse FROM inventory_movements
          WHERE id = NEW.movement_id AND movement_type = 'transfer' AND reference_type = 'transfer_order' AND status = 'in_transit';
        IF NOT FOUND OR m_qty <> NEW.quantity THEN RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Matching transfer movement required'; END IF;
        SELECT l.item_id::text, i.warehouse_id::text, i.sku INTO source_item, source_warehouse, source_sku
          FROM inventory_lots l JOIN inventory_items i ON i.id::text = l.item_id::text WHERE l.id = NEW.source_lot_id
          AND l.lot_number = NEW.lot_number AND l.batch_number IS NOT DISTINCT FROM NEW.batch_number
          AND l.manufacturing_date IS NOT DISTINCT FROM NEW.manufacturing_date AND l.expiry_date IS NOT DISTINCT FROM NEW.expiry_date;
        IF NOT FOUND OR source_item <> m_item OR source_warehouse <> m_warehouse OR m_destination IS NULL THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Matching source lot required'; END IF;
        IF TG_OP = 'INSERT' THEN
          IF NEW.destination_lot_id IS NOT NULL OR NEW.received_at IS NOT NULL THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'New transfer lot must be in transit';
          END IF;
        ELSE
          IF OLD.received_at IS NOT NULL OR NEW.received_at IS NULL OR NEW.destination_lot_id IS NULL OR
            NEW.movement_id IS DISTINCT FROM OLD.movement_id OR NEW.source_lot_id IS DISTINCT FROM OLD.source_lot_id OR
            NEW.lot_number IS DISTINCT FROM OLD.lot_number OR NEW.batch_number IS DISTINCT FROM OLD.batch_number OR
            NEW.manufacturing_date IS DISTINCT FROM OLD.manufacturing_date OR NEW.expiry_date IS DISTINCT FROM OLD.expiry_date OR
            NEW.quantity IS DISTINCT FROM OLD.quantity OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Transfer lot evidence is immutable except for receipt';
          END IF;
          SELECT i.warehouse_id::text, i.sku INTO dest_warehouse, dest_sku FROM inventory_lots l JOIN inventory_items i ON i.id::text = l.item_id::text
            WHERE l.id = NEW.destination_lot_id AND l.lot_number = NEW.lot_number
            AND l.batch_number IS NOT DISTINCT FROM NEW.batch_number
            AND l.manufacturing_date IS NOT DISTINCT FROM NEW.manufacturing_date AND l.expiry_date IS NOT DISTINCT FROM NEW.expiry_date;
          IF NOT FOUND OR dest_warehouse <> m_destination OR dest_sku IS DISTINCT FROM source_sku THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Matching destination lot required';
          END IF;
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_transfer_lot_identity() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      BEGIN
        IF (NEW.item_id IS DISTINCT FROM OLD.item_id OR NEW.lot_number IS DISTINCT FROM OLD.lot_number OR
          NEW.batch_number IS DISTINCT FROM OLD.batch_number OR NEW.manufacturing_date IS DISTINCT FROM OLD.manufacturing_date OR
          NEW.expiry_date IS DISTINCT FROM OLD.expiry_date) AND EXISTS
          (SELECT 1 FROM inventory_transfer_lots WHERE source_lot_id = OLD.id OR destination_lot_id = OLD.id) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Transferred lot identity is immutable';
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_transfer_lot_movement() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      BEGIN
        IF EXISTS (SELECT 1 FROM inventory_transfer_lots WHERE movement_id = OLD.id) AND
          (NEW.id IS DISTINCT FROM OLD.id OR NEW.item_id IS DISTINCT FROM OLD.item_id OR
           NEW.warehouse_id IS DISTINCT FROM OLD.warehouse_id OR NEW.source_warehouse_id IS DISTINCT FROM OLD.source_warehouse_id OR
           NEW.destination_warehouse_id IS DISTINCT FROM OLD.destination_warehouse_id OR NEW.quantity IS DISTINCT FROM OLD.quantity OR
           NEW.movement_type IS DISTINCT FROM OLD.movement_type OR NEW.reference IS DISTINCT FROM OLD.reference OR
           NEW.reference_type IS DISTINCT FROM OLD.reference_type OR
           (NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status = 'in_transit' AND NEW.status = 'completed'))) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Transferred lot movement is immutable except for receipt';
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`DROP TRIGGER IF EXISTS "TRG_transfer_lot_evidence" ON ${ns}.inventory_transfer_lots`);
    await runner.query(`CREATE TRIGGER "TRG_transfer_lot_evidence" BEFORE INSERT OR UPDATE OR DELETE ON ${ns}.inventory_transfer_lots
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_transfer_lot_evidence()`);
    await runner.query(`DROP TRIGGER IF EXISTS "TRG_transfer_lot_identity" ON ${ns}.inventory_lots`);
    await runner.query(`CREATE TRIGGER "TRG_transfer_lot_identity" BEFORE UPDATE ON ${ns}.inventory_lots
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_transfer_lot_identity()`);
    await runner.query(`DROP TRIGGER IF EXISTS "TRG_transfer_lot_movement" ON ${ns}.inventory_movements`);
    await runner.query(`CREATE TRIGGER "TRG_transfer_lot_movement" BEFORE UPDATE ON ${ns}.inventory_movements
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_transfer_lot_movement()`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM inventory_transfer_lots');
    if (Number(count)) throw new Error('Transfer lot evidence cannot be removed by rollback');
    await runner.query('DROP TRIGGER IF EXISTS "TRG_transfer_lot_identity" ON inventory_lots');
    await runner.query('DROP TRIGGER IF EXISTS "TRG_transfer_lot_movement" ON inventory_movements');
    await runner.query('DROP TABLE IF EXISTS inventory_transfer_lots');
    await runner.query('DROP FUNCTION IF EXISTS guard_transfer_lot_identity()');
    await runner.query('DROP FUNCTION IF EXISTS guard_transfer_lot_movement()');
    await runner.query('DROP FUNCTION IF EXISTS guard_transfer_lot_evidence()');
  }
}
