import { MigrationInterface, QueryRunner } from 'typeorm';
import { ReturnRecovery20261227090000 } from './20261227090000-ReturnRecovery';

export class PartialReturnRecovery20261229210000 implements MigrationInterface {
  name = 'PartialReturnRecovery20261229210000';

  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ schema }] = await runner.query('SELECT current_schema() AS schema');
    const ns = '"' + String(schema).replace(/"/g, '""') + '"';
    await runner.query('ALTER TABLE inbound_rma_returns ADD COLUMN IF NOT EXISTS recovered_quantity numeric(12,4) NOT NULL DEFAULT 0');
    await runner.query("UPDATE inbound_rma_returns SET recovered_quantity = returned_quantity WHERE status = 'recovered' AND recovered_quantity = 0");
    await runner.query('ALTER TABLE inbound_rma_returns DROP CONSTRAINT IF EXISTS "CHK_inbound_return_recovered_quantity"');
    await runner.query(`ALTER TABLE inbound_rma_returns ADD CONSTRAINT "CHK_inbound_return_recovered_quantity"
      CHECK (recovered_quantity >= 0 AND recovered_quantity <= returned_quantity
      AND (status <> 'recovered' OR recovered_quantity = returned_quantity)
      AND (recovered_quantity < returned_quantity OR status = 'recovered')
      AND (status <> 'cancelled' OR recovered_quantity = 0))`);
    await runner.query(`CREATE TABLE IF NOT EXISTS inbound_return_recoveries (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      return_id uuid NOT NULL, client_request_id uuid NOT NULL,
      quantity numeric(12,4) NOT NULL CHECK (quantity > 0), movement_id uuid NOT NULL,
      actor_id uuid NOT NULL, reason text NOT NULL, created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'inbound_return_recoveries'::regclass
        AND conname = 'FK_inbound_return_recovery_return') THEN
        ALTER TABLE inbound_return_recoveries ADD CONSTRAINT "FK_inbound_return_recovery_return"
          FOREIGN KEY (return_id) REFERENCES inbound_rma_returns(id);
      END IF;
    END; $$`);
    await runner.query('ALTER TABLE inbound_return_recoveries DROP CONSTRAINT IF EXISTS "CHK_inbound_return_recovery_quantity"');
    await runner.query('ALTER TABLE inbound_return_recoveries ADD CONSTRAINT "CHK_inbound_return_recovery_quantity" CHECK (quantity > 0)');
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_inbound_return_recovery_immutable()
      RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Recovery history is immutable';
      END; $$`);
    await runner.query('DROP TRIGGER IF EXISTS "TRG_inbound_return_recovery_immutable" ON inbound_return_recoveries');
    await runner.query(`CREATE TRIGGER "TRG_inbound_return_recovery_immutable" BEFORE UPDATE OR DELETE
      ON inbound_return_recoveries FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_inbound_return_recovery_immutable()`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inbound_return_recovery_request" ON inbound_return_recoveries (organization_id, client_request_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_inbound_return_recovery_history" ON inbound_return_recoveries (organization_id, return_id, created_at)');
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_inbound_rma_return_quantity()
      RETURNS trigger LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE receipt_accepted numeric; other_returned numeric;
      BEGIN
        IF TG_OP = 'UPDATE' THEN
          IF OLD.recovered_quantity > 0 AND (NEW.recovered_quantity < OLD.recovered_quantity
            OR NEW.returned_quantity <> OLD.returned_quantity OR NEW.receipt_id <> OLD.receipt_id
            OR NEW.organization_id <> OLD.organization_id OR NEW.status = 'cancelled') THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Recovered return evidence cannot be changed';
          END IF;
          -- Allow the previous release's full-recovery writer during a rolling deployment.
          IF NEW.status = 'recovered' AND OLD.recovered_quantity = 0 AND NEW.recovered_quantity = 0 THEN
            NEW.recovered_quantity := NEW.returned_quantity;
          END IF;
        END IF;
        IF NEW.status IN ('cancelled', 'recovered') THEN RETURN NEW; END IF;
        SELECT accepted_quantity INTO receipt_accepted FROM inventory_inbound_receipts
          WHERE id = NEW.receipt_id AND organization_id = NEW.organization_id FOR UPDATE;
        IF receipt_accepted IS NULL THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Referenced receipt does not exist in this workspace';
        END IF;
        SELECT COALESCE(SUM(returned_quantity - recovered_quantity), 0) INTO other_returned
          FROM inbound_rma_returns WHERE receipt_id = NEW.receipt_id AND organization_id = NEW.organization_id
          AND status NOT IN ('cancelled', 'recovered') AND id IS DISTINCT FROM NEW.id;
        IF other_returned + NEW.returned_quantity - NEW.recovered_quantity > receipt_accepted THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Cumulative net returned quantity cannot exceed accepted receipt quantity';
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query('DROP TRIGGER IF EXISTS "TRG_inbound_rma_return_quantity" ON inbound_rma_returns');
    await runner.query(`CREATE TRIGGER "TRG_inbound_rma_return_quantity" BEFORE INSERT OR UPDATE OF returned_quantity, recovered_quantity, status, receipt_id, organization_id
      ON inbound_rma_returns FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_inbound_rma_return_quantity()`);
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ schema }] = await runner.query('SELECT current_schema() AS schema');
    const ns = '"' + String(schema).replace(/"/g, '""') + '"';
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM inbound_return_recoveries');
    const [{ partial }] = await runner.query("SELECT COUNT(*) AS partial FROM inbound_rma_returns WHERE recovered_quantity > 0 AND status <> 'recovered'");
    if (Number(count) || Number(partial)) throw new Error('Recovery history must be reconciled before rollback');
    await runner.query('DROP TRIGGER IF EXISTS "TRG_inbound_rma_return_quantity" ON inbound_rma_returns');
    await new ReturnRecovery20261227090000().up(runner);
    await runner.query(`CREATE TRIGGER "TRG_inbound_rma_return_quantity" BEFORE INSERT OR UPDATE OF returned_quantity, status
      ON inbound_rma_returns FOR EACH ROW EXECUTE FUNCTION guard_inbound_rma_return_quantity()`);
    await runner.query('DROP TABLE inbound_return_recoveries');
    await runner.query(`DROP FUNCTION IF EXISTS ${ns}.guard_inbound_return_recovery_immutable()`);
    await runner.query('ALTER TABLE inbound_rma_returns DROP CONSTRAINT "CHK_inbound_return_recovered_quantity"');
    await runner.query('ALTER TABLE inbound_rma_returns DROP COLUMN recovered_quantity');
  }
}
