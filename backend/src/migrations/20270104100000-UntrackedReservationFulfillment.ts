import { MigrationInterface, QueryRunner } from 'typeorm';

export class UntrackedReservationFulfillment20270104100000 implements MigrationInterface {
  name = 'UntrackedReservationFulfillment20270104100000';

  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE inventory_lot_issues ALTER COLUMN lot_id DROP NOT NULL');
    await runner.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CHK_issue_lot_or_reservation'
        AND conrelid = 'inventory_lot_issues'::regclass) THEN
        ALTER TABLE inventory_lot_issues ADD CONSTRAINT "CHK_issue_lot_or_reservation"
          CHECK (lot_id IS NOT NULL OR (reservation_id IS NOT NULL AND disposition = 'issue'));
      END IF;
    END $$`);
    const [{ schema }] = await runner.query('SELECT current_schema() AS schema');
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    // Preserve the existing immutable evidence checks while allowing a
    // reservation-owned issue from the untracked portion of stock.
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_lot_issue_history() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE movement uuid; expected_type text; expected_ref text;
      BEGIN
        IF TG_OP = 'DELETE' THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Issue history cannot be deleted';
        END IF;
        IF TG_OP = 'UPDATE' THEN
          IF OLD.reversed_at IS NOT NULL OR NEW.reversed_at IS NULL OR
            NEW.id IS DISTINCT FROM OLD.id OR NEW.item_id IS DISTINCT FROM OLD.item_id OR
            NEW.lot_id IS DISTINCT FROM OLD.lot_id OR NEW.reservation_id IS DISTINCT FROM OLD.reservation_id OR
            NEW.disposition IS DISTINCT FROM OLD.disposition OR NEW.disposal_category IS DISTINCT FROM OLD.disposal_category OR
            NEW.client_request_id IS DISTINCT FROM OLD.client_request_id OR
            NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint OR NEW.quantity IS DISTINCT FROM OLD.quantity OR
            NEW.reference IS DISTINCT FROM OLD.reference OR NEW.reason IS DISTINCT FROM OLD.reason OR
            NEW.movement_id IS DISTINCT FROM OLD.movement_id OR NEW.issued_by IS DISTINCT FROM OLD.issued_by OR
            NEW.created_at IS DISTINCT FROM OLD.created_at THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Issue history is immutable except for reversal';
          END IF;
          movement := NEW.reversal_movement_id; expected_type := 'in'; expected_ref := 'lot_issue_reversal';
        ELSE
          IF NEW.reversed_at IS NOT NULL THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'New issue cannot be reversed';
          END IF;
          movement := NEW.movement_id; expected_type := 'out'; expected_ref := 'lot_issue';
        END IF;
        IF (NEW.lot_id IS NULL AND (NEW.reservation_id IS NULL OR NEW.disposition <> 'issue')) OR
          (NEW.lot_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ${ns}.inventory_lots
            WHERE id = NEW.lot_id AND item_id::text = NEW.item_id::text)) OR
          NOT EXISTS (SELECT 1 FROM ${ns}.inventory_movements WHERE id = movement AND item_id::text = NEW.item_id::text
            AND quantity = NEW.quantity AND movement_type = expected_type AND reference_type = expected_ref) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Matching stock and movement evidence required';
        END IF;
        RETURN NEW;
      END $$`);
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) FROM inventory_lot_issues WHERE lot_id IS NULL');
    if (Number(count)) throw new Error('Preserve untracked fulfillment history before rollback');
    await runner.query('ALTER TABLE inventory_lot_issues DROP CONSTRAINT IF EXISTS "CHK_issue_lot_or_reservation", ALTER COLUMN lot_id SET NOT NULL');
    const [{ schema }] = await runner.query('SELECT current_schema() AS schema');
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_lot_issue_history() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE movement uuid; expected_type text; expected_ref text;
      BEGIN
        IF TG_OP = 'DELETE' THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Issue history cannot be deleted';
        END IF;
        IF TG_OP = 'UPDATE' THEN
          IF OLD.reversed_at IS NOT NULL OR NEW.reversed_at IS NULL OR
            NEW.id IS DISTINCT FROM OLD.id OR NEW.item_id IS DISTINCT FROM OLD.item_id OR
            NEW.lot_id IS DISTINCT FROM OLD.lot_id OR NEW.client_request_id IS DISTINCT FROM OLD.client_request_id OR
            NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint OR NEW.quantity IS DISTINCT FROM OLD.quantity OR
            NEW.reference IS DISTINCT FROM OLD.reference OR NEW.reason IS DISTINCT FROM OLD.reason OR
            NEW.movement_id IS DISTINCT FROM OLD.movement_id OR NEW.issued_by IS DISTINCT FROM OLD.issued_by OR
            NEW.created_at IS DISTINCT FROM OLD.created_at THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Issue history is immutable except for reversal';
          END IF;
          movement := NEW.reversal_movement_id; expected_type := 'in'; expected_ref := 'lot_issue_reversal';
        ELSE
          IF NEW.reversed_at IS NOT NULL THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'New issue cannot be reversed';
          END IF;
          movement := NEW.movement_id; expected_type := 'out'; expected_ref := 'lot_issue';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM ${ns}.inventory_lots
            WHERE id = NEW.lot_id AND item_id::text = NEW.item_id::text) OR
          NOT EXISTS (SELECT 1 FROM ${ns}.inventory_movements WHERE id = movement AND item_id::text = NEW.item_id::text
            AND quantity = NEW.quantity AND movement_type = expected_type AND reference_type = expected_ref) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Matching stock and movement evidence required';
        END IF;
        RETURN NEW;
      END $$`);
  }
}
