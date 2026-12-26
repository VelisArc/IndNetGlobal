import { MigrationInterface, QueryRunner } from 'typeorm';

export class VariantStockReconciliation20261228003000 implements MigrationInterface {
  name = 'VariantStockReconciliation20261228003000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE catalog_variant_stock_events ADD COLUMN IF NOT EXISTS reason varchar(500)');
    await runner.query('ALTER TABLE catalog_variant_stock_events DROP CONSTRAINT IF EXISTS "CK_variant_stock_event_type"');
    await runner.query(`ALTER TABLE catalog_variant_stock_events ADD CONSTRAINT "CK_variant_stock_event_type"
      CHECK (type IN ('opening','adjustment','reservation','release','reconciliation','return'))`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query(`SELECT COUNT(*) AS count FROM catalog_variant_stock_events
      WHERE type = 'reconciliation' OR reason IS NOT NULL`);
    if (Number(count)) throw new Error('Preserve stock reconciliation history before rollback');
    await runner.query('ALTER TABLE catalog_variant_stock_events DROP CONSTRAINT IF EXISTS "CK_variant_stock_event_type"');
    await runner.query(`ALTER TABLE catalog_variant_stock_events ADD CONSTRAINT "CK_variant_stock_event_type"
      CHECK (type IN ('opening','adjustment','reservation','release','return'))`);
    await runner.query('ALTER TABLE catalog_variant_stock_events DROP COLUMN IF EXISTS reason');
  }
}
