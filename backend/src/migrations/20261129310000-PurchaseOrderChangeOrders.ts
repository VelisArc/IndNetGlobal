import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Purchase order change orders: traceable, approved amendments to issued POs.
 */
export class PurchaseOrderChangeOrders20261129310000 implements MigrationInterface {
  name = 'PurchaseOrderChangeOrders20261129310000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS po_change_orders (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      purchase_order_id uuid NOT NULL,
      change_number integer NOT NULL DEFAULT 1,
      title varchar(255) NOT NULL,
      reason text,
      status varchar(24) NOT NULL DEFAULT 'draft',
      changes jsonb NOT NULL DEFAULT '[]'::jsonb,
      value_delta numeric(18,2) NOT NULL DEFAULT 0,
      notes text,
      requested_by uuid,
      approved_by uuid,
      submitted_at timestamp,
      decided_at timestamp,
      applied_at timestamp,
      decision_note text,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "FK_po_change_order_po" FOREIGN KEY (purchase_order_id)
        REFERENCES procurement_purchase_orders(id) ON DELETE RESTRICT,
      CONSTRAINT "CHK_po_change_order_status" CHECK (status IN ('draft','pending','approved','rejected','applied','cancelled')),
      CONSTRAINT "CHK_po_change_order_number" CHECK (change_number > 0)
    )`);

    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_po_change_order_number" ON po_change_orders (purchase_order_id, change_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_po_change_order_org_status" ON po_change_orders (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_po_change_order_po" ON po_change_orders (purchase_order_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS po_change_orders');
  }
}
