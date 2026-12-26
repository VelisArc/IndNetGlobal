import { MigrationInterface, QueryRunner } from 'typeorm';

export class LotDisposals20261227235000 implements MigrationInterface {
  name = 'LotDisposals20261227235000';

  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE inventory_lot_issues ADD COLUMN IF NOT EXISTS disposition varchar(20) NOT NULL DEFAULT 'issue'`);
    await runner.query(`ALTER TABLE inventory_lot_issues ADD COLUMN IF NOT EXISTS disposal_category varchar(20)`);
    await runner.query(`ALTER TABLE inventory_lot_issues ADD CONSTRAINT "CHK_lot_disposition"
      CHECK ((disposition = 'issue' AND disposal_category IS NULL) OR
        (disposition = 'disposal' AND disposal_category IS NOT NULL AND
         disposal_category IN ('expired', 'damaged', 'contaminated', 'recalled', 'other') AND reservation_id IS NULL AND reversed_at IS NULL))`);
    await runner.query(`CREATE OR REPLACE FUNCTION guard_lot_disposition() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.disposition IS DISTINCT FROM OLD.disposition OR NEW.disposal_category IS DISTINCT FROM OLD.disposal_category THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Lot disposition is immutable';
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`CREATE TRIGGER "TRG_lot_disposition" BEFORE UPDATE ON inventory_lot_issues
      FOR EACH ROW EXECUTE FUNCTION guard_lot_disposition()`);
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query(`SELECT COUNT(*) AS count FROM inventory_lot_issues WHERE disposition = 'disposal'`);
    if (Number(count)) throw new Error('Physical disposal evidence cannot be removed by rollback');
    await runner.query(`DROP TRIGGER IF EXISTS "TRG_lot_disposition" ON inventory_lot_issues`);
    await runner.query(`DROP FUNCTION IF EXISTS guard_lot_disposition()`);
    await runner.query(`ALTER TABLE inventory_lot_issues DROP CONSTRAINT IF EXISTS "CHK_lot_disposition", DROP COLUMN IF EXISTS disposal_category, DROP COLUMN IF EXISTS disposition`);
  }
}
