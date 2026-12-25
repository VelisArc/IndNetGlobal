import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReturnRecovery20261227090000 implements MigrationInterface {
  name = 'ReturnRecovery20261227090000';

  private async installGuard(runner: QueryRunner, recovered: boolean) {
    const [{ schema }] = await runner.query('SELECT current_schema() AS schema');
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    const ignored = recovered ? "'cancelled', 'recovered'" : "'cancelled'";
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_inbound_rma_return_quantity()
      RETURNS trigger LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE receipt_accepted numeric; other_returned numeric;
      BEGIN
        IF NEW.status IN (${ignored}) THEN RETURN NEW; END IF;
        SELECT accepted_quantity INTO receipt_accepted FROM ${ns}.inventory_inbound_receipts
          WHERE id = NEW.receipt_id AND organization_id = NEW.organization_id FOR UPDATE;
        IF receipt_accepted IS NULL THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Referenced receipt does not exist in this workspace';
        END IF;
        SELECT COALESCE(SUM(returned_quantity), 0) INTO other_returned FROM ${ns}.inbound_rma_returns
          WHERE receipt_id = NEW.receipt_id AND organization_id = NEW.organization_id
          AND status NOT IN (${ignored}) AND id IS DISTINCT FROM NEW.id;
        IF other_returned + NEW.returned_quantity > receipt_accepted THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Cumulative returned quantity cannot exceed accepted receipt quantity';
        END IF;
        RETURN NEW;
      END $$`);
  }

  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE inbound_rma_returns DROP CONSTRAINT IF EXISTS "CHK_inbound_rma_recovered_evidence"');
    await runner.query(`ALTER TABLE inbound_rma_returns ADD CONSTRAINT "CHK_inbound_rma_recovered_evidence"
      CHECK (status <> 'recovered' OR (stock_reversed = false AND reverse_movement_id IS NOT NULL
      AND credit_note_invoice_id IS NULL AND credit_status <> 'credited'))`);
    await this.installGuard(runner, true);
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query("SELECT COUNT(*) AS count FROM inbound_rma_returns WHERE status = 'recovered'");
    if (Number(count)) throw new Error('Recovered returns must be reconciled before rolling back this migration');
    await this.installGuard(runner, false);
    await runner.query('ALTER TABLE inbound_rma_returns DROP CONSTRAINT IF EXISTS "CHK_inbound_rma_recovered_evidence"');
  }
}
