import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Auto Replenishment & Purchase Automation: reorder points, auto POs, supplier rankings.
 */
export class AutoReplenishment20261201140000 implements MigrationInterface {
  name = 'AutoReplenishment20261201140000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS reorder_points (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      item_id varchar(200) NOT NULL,
      min_quantity numeric(14,4) NOT NULL DEFAULT 0,
      max_quantity numeric(14,4) NOT NULL DEFAULT 0,
      reorder_quantity numeric(14,4) NOT NULL DEFAULT 0,
      lead_time_days integer NOT NULL DEFAULT 7,
      preferred_supplier_id varchar(100),
      is_active boolean NOT NULL DEFAULT true,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reorder_point_org_item" ON reorder_points (organization_id, item_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reorder_point_org_active" ON reorder_points (organization_id, is_active)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS auto_purchase_orders (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      po_number varchar(40) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'pending',
      supplier_id varchar(100),
      line_items jsonb NOT NULL DEFAULT '[]'::jsonb,
      total_amount numeric(14,2) NOT NULL DEFAULT 0,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      notes text,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_auto_po_number" ON auto_purchase_orders (organization_id, po_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_auto_po_org_status" ON auto_purchase_orders (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_auto_po_org_created" ON auto_purchase_orders (organization_id, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS supplier_rankings (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      supplier_id varchar(100) NOT NULL,
      ranking varchar(20) NOT NULL DEFAULT 'approved',
      quality_score numeric(5,2) NOT NULL DEFAULT 0,
      delivery_score numeric(5,2) NOT NULL DEFAULT 0,
      price_score numeric(5,2) NOT NULL DEFAULT 0,
      composite_score numeric(5,2) NOT NULL DEFAULT 0,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_supplier_ranking_org_supplier" ON supplier_rankings (organization_id, supplier_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_supplier_ranking_org_ranking" ON supplier_rankings (organization_id, ranking)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS supplier_rankings');
    await runner.query('DROP TABLE IF EXISTS auto_purchase_orders');
    await runner.query('DROP TABLE IF EXISTS reorder_points');
  }
}
