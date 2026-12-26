import { MigrationInterface, QueryRunner } from 'typeorm';

export class MarketplaceVariantReturns20261229100000 implements MigrationInterface {
  name = 'MarketplaceVariantReturns20261229100000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS marketplace_variant_returns (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), order_id varchar NOT NULL,
      seller_org_id varchar NOT NULL, product_id varchar NOT NULL, variant_id varchar NOT NULL,
      request_id varchar(36) NOT NULL, quantity integer NOT NULL CHECK (quantity > 0),
      reason text NOT NULL, actor_user_id varchar NOT NULL,
      created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_marketplace_variant_return_request"
      ON marketplace_variant_returns (order_id, request_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_marketplace_variant_return_seller"
      ON marketplace_variant_returns (seller_org_id, order_id, created_at)`);
    await runner.query(`CREATE OR REPLACE FUNCTION prevent_marketplace_variant_return_mutation()
      RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
        RAISE EXCEPTION 'Marketplace return receipts are append-only';
      END; $$`);
    await runner.query('DROP TRIGGER IF EXISTS protect_marketplace_variant_returns ON marketplace_variant_returns');
    await runner.query(`CREATE TRIGGER protect_marketplace_variant_returns BEFORE UPDATE OR DELETE
      ON marketplace_variant_returns FOR EACH ROW EXECUTE FUNCTION prevent_marketplace_variant_return_mutation()`);
    await runner.query('ALTER TABLE catalog_variant_stock_events DROP CONSTRAINT IF EXISTS "CK_variant_stock_event_type"');
    await runner.query(`ALTER TABLE catalog_variant_stock_events ADD CONSTRAINT "CK_variant_stock_event_type"
      CHECK (type IN ('opening','adjustment','reservation','release','reconciliation','return'))`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM marketplace_variant_returns');
    if (Number(count)) throw new Error('Preserve marketplace return receipts before rollback');
    const [{ events }] = await runner.query("SELECT COUNT(*) AS events FROM catalog_variant_stock_events WHERE type = 'return'");
    if (Number(events)) throw new Error('Preserve marketplace return stock history before rollback');
    await runner.query('DROP TABLE marketplace_variant_returns');
    await runner.query('DROP FUNCTION IF EXISTS prevent_marketplace_variant_return_mutation()');
    await runner.query('ALTER TABLE catalog_variant_stock_events DROP CONSTRAINT IF EXISTS "CK_variant_stock_event_type"');
    await runner.query(`ALTER TABLE catalog_variant_stock_events ADD CONSTRAINT "CK_variant_stock_event_type"
      CHECK (type IN ('opening','adjustment','reservation','release','reconciliation'))`);
  }
}
