import { MigrationInterface, QueryRunner } from 'typeorm';

export class StockControl20261113170000 implements MigrationInterface {
  name = 'StockControl20261113170000';
  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS inventory_stocktakes (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      warehouse_id uuid NOT NULL, warehouse_name varchar(300) NOT NULL, title varchar(200) NOT NULL,
      notes text NOT NULL DEFAULT '', status varchar(20) NOT NULL DEFAULT 'counting',
      created_by uuid NOT NULL, submitted_by uuid, submitted_at timestamp,
      reviewed_by uuid, reviewed_at timestamp, review_notes text, adjustment_id uuid,
      version integer NOT NULL DEFAULT 1, created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_stocktakes_workspace_status" ON inventory_stocktakes (organization_id, status, created_at)`,
    );
    await runner.query(`CREATE TABLE IF NOT EXISTS inventory_stocktake_lines (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      stocktake_id uuid NOT NULL REFERENCES inventory_stocktakes(id) ON DELETE CASCADE,
      item_id uuid NOT NULL, sku varchar(100) NOT NULL, name varchar(300) NOT NULL, unit varchar(50),
      baseline_quantity numeric(12,4) NOT NULL, baseline_version integer NOT NULL,
      counted_quantity numeric(12,4) CHECK (counted_quantity >= 0), counted_by uuid,
      counted_at timestamp, notes text NOT NULL DEFAULT ''
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_stocktake_item" ON inventory_stocktake_lines (stocktake_id, item_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_stocktake_lines_workspace" ON inventory_stocktake_lines (organization_id, stocktake_id)`,
    );
    await runner.query(`CREATE TABLE IF NOT EXISTS inventory_stocktake_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      stocktake_id uuid NOT NULL REFERENCES inventory_stocktakes(id) ON DELETE CASCADE,
      actor_id uuid NOT NULL, actor_name varchar(200) NOT NULL, kind varchar(30) NOT NULL,
      message text NOT NULL, metadata text, created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_stocktake_events_timeline" ON inventory_stocktake_events (organization_id, stocktake_id, created_at)`,
    );
  }
  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS inventory_stocktake_events');
    await runner.query('DROP TABLE IF EXISTS inventory_stocktake_lines');
    await runner.query('DROP TABLE IF EXISTS inventory_stocktakes');
  }
}
