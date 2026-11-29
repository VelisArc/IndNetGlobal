import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Supply-chain financial settlement, supplier return RMA recovery, and
 * landed-cost allocation against inbound receipts.
 *
 * Strictly additive so existing rows and older application code remain safe.
 */
export class SupplyChainSettlementAndLandedCost20261129150000
  implements MigrationInterface
{
  name = 'SupplyChainSettlementAndLandedCost20261129150000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(
      `ALTER TABLE inventory_inbound_plans ADD COLUMN IF NOT EXISTS replacement_for_return_id uuid`,
    );

    await runner.query(
      `ALTER TABLE inventory_inbound_receipts ADD COLUMN IF NOT EXISTS unit_purchase_cost numeric(15,4)`,
    );
    await runner.query(
      `ALTER TABLE inventory_inbound_receipts ADD COLUMN IF NOT EXISTS landed_cost_per_unit numeric(15,4) NOT NULL DEFAULT 0`,
    );
    await runner.query(
      `ALTER TABLE inventory_inbound_receipts ADD COLUMN IF NOT EXISTS effective_unit_cost numeric(15,4)`,
    );

    await runner.query(
      `ALTER TABLE inventory_inbound_returns ADD COLUMN IF NOT EXISTS recovery_status varchar(30) NOT NULL DEFAULT 'not_required'`,
    );
    await runner.query(
      `ALTER TABLE inventory_inbound_returns ADD COLUMN IF NOT EXISTS supplier_rma_number varchar(120)`,
    );
    await runner.query(
      `ALTER TABLE inventory_inbound_returns ADD COLUMN IF NOT EXISTS supplier_acknowledged_at timestamp`,
    );
    await runner.query(
      `ALTER TABLE inventory_inbound_returns ADD COLUMN IF NOT EXISTS supplier_reference_notes text NOT NULL DEFAULT ''`,
    );
    await runner.query(
      `ALTER TABLE inventory_inbound_returns ADD COLUMN IF NOT EXISTS replacement_plan_id uuid`,
    );
    await runner.query(
      `ALTER TABLE inventory_inbound_returns ADD COLUMN IF NOT EXISTS credit_note_invoice_id uuid`,
    );
    await runner.query(
      `ALTER TABLE inventory_inbound_returns ADD COLUMN IF NOT EXISTS credit_amount numeric(15,2)`,
    );
    await runner.query(
      `ALTER TABLE inventory_inbound_returns ADD COLUMN IF NOT EXISTS credit_currency varchar(10)`,
    );
    await runner.query(
      `ALTER TABLE inventory_inbound_returns ADD COLUMN IF NOT EXISTS settled_by uuid`,
    );
    await runner.query(
      `ALTER TABLE inventory_inbound_returns ADD COLUMN IF NOT EXISTS settler_name varchar(200)`,
    );
    await runner.query(
      `ALTER TABLE inventory_inbound_returns ADD COLUMN IF NOT EXISTS settled_at timestamp`,
    );
    await runner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'CHK_inbound_return_recovery_status'
        ) THEN
          ALTER TABLE inventory_inbound_returns
            ADD CONSTRAINT "CHK_inbound_return_recovery_status"
            CHECK (recovery_status IN ('not_required','awaiting_supplier','acknowledged','in_replacement','credited','settled','disputed'));
        END IF;
      END $$;
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_return_recovery" ON inventory_inbound_returns (organization_id, recovery_status, status)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS inventory_inbound_landed_costs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      plan_id uuid NOT NULL REFERENCES inventory_inbound_plans(id),
      receipt_id uuid NOT NULL REFERENCES inventory_inbound_receipts(id),
      purchase_order_id uuid,
      invoice_id uuid,
      cost_type varchar(30) NOT NULL,
      description varchar(300) NOT NULL,
      amount numeric(15,2) NOT NULL,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      allocated_unit_cost numeric(15,4) NOT NULL,
      applied_to_inventory boolean NOT NULL DEFAULT true,
      created_by uuid NOT NULL,
      creator_name varchar(200) NOT NULL,
      client_request_id uuid NOT NULL,
      request_fingerprint varchar(64) NOT NULL,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_inbound_landed_cost_amount" CHECK (amount > 0),
      CONSTRAINT "CHK_inbound_landed_cost_type" CHECK (cost_type IN ('freight','customs_duty','insurance','handling','packaging','inspection','other'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inbound_landed_cost_request" ON inventory_inbound_landed_costs (organization_id, client_request_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_landed_cost_plan" ON inventory_inbound_landed_costs (organization_id, plan_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_inbound_landed_cost_receipt" ON inventory_inbound_landed_costs (organization_id, receipt_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS inventory_inbound_landed_costs');
    await runner.query(
      'DROP INDEX IF EXISTS "IDX_inbound_return_recovery"',
    );
    await runner.query(
      'ALTER TABLE inventory_inbound_returns DROP CONSTRAINT IF EXISTS "CHK_inbound_return_recovery_status"',
    );
    for (const col of [
      'settled_at',
      'settler_name',
      'settled_by',
      'credit_currency',
      'credit_amount',
      'credit_note_invoice_id',
      'replacement_plan_id',
      'supplier_reference_notes',
      'supplier_acknowledged_at',
      'supplier_rma_number',
      'recovery_status',
    ]) {
      await runner.query(
        `ALTER TABLE inventory_inbound_returns DROP COLUMN IF EXISTS ${col}`,
      );
    }
    for (const col of [
      'effective_unit_cost',
      'landed_cost_per_unit',
      'unit_purchase_cost',
    ]) {
      await runner.query(
        `ALTER TABLE inventory_inbound_receipts DROP COLUMN IF EXISTS ${col}`,
      );
    }
    await runner.query(
      'ALTER TABLE inventory_inbound_plans DROP COLUMN IF EXISTS replacement_for_return_id',
    );
  }
}
