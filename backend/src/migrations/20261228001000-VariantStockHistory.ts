import { MigrationInterface, QueryRunner } from 'typeorm';

export class VariantStockHistory20261228001000 implements MigrationInterface {
  name = 'VariantStockHistory20261228001000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS catalog_variant_stock_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      product_id varchar NOT NULL, variant_id varchar NOT NULL, sequence integer NOT NULL,
      type varchar(20) NOT NULL, quantity_before integer NOT NULL, quantity_after integer NOT NULL,
      quantity_change integer NOT NULL, order_id varchar, actor_user_id varchar,
      created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "UQ_variant_stock_event_sequence" UNIQUE (variant_id, sequence),
      CONSTRAINT "CK_variant_stock_event_balance" CHECK (quantity_before >= 0 AND quantity_after >= 0
        AND quantity_change = quantity_after - quantity_before AND sequence > 0),
      CONSTRAINT "CK_variant_stock_event_type" CHECK (type IN ('opening','adjustment','reservation','release'))
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_variant_stock_events_lookup"
      ON catalog_variant_stock_events (organization_id, product_id, variant_id, sequence)`);
    // Establish the current balance. Historical changes cannot be reconstructed.
    await runner.query(`INSERT INTO catalog_variant_stock_events
      (organization_id, product_id, variant_id, sequence, type, quantity_before, quantity_after, quantity_change)
      SELECT p.organization_id, v.product_id, CAST(v.id AS text), 1, 'opening', 0, v.stock_quantity, v.stock_quantity
      FROM catalog_product_variants v JOIN catalog_products p ON CAST(p.id AS text) = CAST(v.product_id AS text)
      WHERE NOT EXISTS (SELECT 1 FROM catalog_variant_stock_events e WHERE e.variant_id = CAST(v.id AS text))`);
    await runner.query(`CREATE OR REPLACE FUNCTION prevent_variant_stock_event_mutation()
      RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
        RAISE EXCEPTION 'Variant stock history is append-only';
      END; $$`);
    await runner.query(`DROP TRIGGER IF EXISTS protect_variant_stock_history ON catalog_variant_stock_events`);
    await runner.query(`CREATE TRIGGER protect_variant_stock_history BEFORE UPDATE OR DELETE
      ON catalog_variant_stock_events FOR EACH ROW EXECUTE FUNCTION prevent_variant_stock_event_mutation()`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM catalog_variant_stock_events');
    if (Number(count)) throw new Error('Preserve variant stock history before rollback');
    await runner.query('DROP TABLE IF EXISTS catalog_variant_stock_events');
    await runner.query('DROP FUNCTION IF EXISTS prevent_variant_stock_event_mutation()');
  }
}
