import { MigrationInterface, QueryRunner } from 'typeorm';

export class LotReservationFulfillment20261227150000 implements MigrationInterface {
  name = 'LotReservationFulfillment20261227150000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE inventory_lot_issues ADD COLUMN IF NOT EXISTS reservation_id uuid');
    await runner.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_lot_issue_reservation'
        AND conrelid = 'inventory_lot_issues'::regclass) THEN
        ALTER TABLE inventory_lot_issues ADD CONSTRAINT "FK_lot_issue_reservation"
          FOREIGN KEY (reservation_id) REFERENCES inventory_reservations(id);
      END IF;
    END $$`);
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_lot_issue_reservation" ON inventory_lot_issues (reservation_id, created_at)');
    const [{ schema }] = await runner.query('SELECT current_schema() AS schema');
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_lot_reservation_fulfillment() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE reservation_item uuid; released numeric; other_issues numeric; releases numeric;
      BEGIN
        IF TG_OP = 'UPDATE' AND NEW.reservation_id IS DISTINCT FROM OLD.reservation_id THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Issue reservation identity is immutable';
        END IF;
        IF NEW.reservation_id IS NULL THEN RETURN NEW; END IF;
        SELECT item_id, released_quantity INTO reservation_item, released FROM ${ns}.inventory_reservations
          WHERE id = NEW.reservation_id FOR UPDATE;
        IF NOT FOUND OR reservation_item <> NEW.item_id THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Matching item reservation required';
        END IF;
        SELECT COALESCE(SUM(quantity), 0) INTO other_issues FROM ${ns}.inventory_lot_issues
          WHERE reservation_id = NEW.reservation_id AND id IS DISTINCT FROM NEW.id AND reversed_at IS NULL;
        SELECT COALESCE(SUM(quantity), 0) INTO releases FROM ${ns}.inventory_reservation_releases
          WHERE reservation_id = NEW.reservation_id;
        IF TG_OP = 'INSERT' AND NEW.reversed_at IS NULL THEN other_issues := other_issues + NEW.quantity; END IF;
        IF released < other_issues + releases THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Reservation balance lacks fulfillment evidence';
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`DROP TRIGGER IF EXISTS "TRG_lot_reservation_fulfillment" ON ${ns}.inventory_lot_issues`);
    await runner.query(`CREATE TRIGGER "TRG_lot_reservation_fulfillment" BEFORE INSERT OR UPDATE ON ${ns}.inventory_lot_issues
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_lot_reservation_fulfillment()`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM inventory_lot_issues WHERE reservation_id IS NOT NULL');
    if (Number(count)) throw new Error('Reservation fulfillment evidence cannot be removed by rollback');
    await runner.query('DROP TRIGGER IF EXISTS "TRG_lot_reservation_fulfillment" ON inventory_lot_issues');
    await runner.query('DROP FUNCTION IF EXISTS guard_lot_reservation_fulfillment()');
    await runner.query('DROP INDEX IF EXISTS "IDX_lot_issue_reservation"');
    await runner.query('ALTER TABLE inventory_lot_issues DROP CONSTRAINT IF EXISTS "FK_lot_issue_reservation", DROP COLUMN IF EXISTS reservation_id');
  }
}
