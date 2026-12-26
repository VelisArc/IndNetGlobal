import { MigrationInterface, QueryRunner } from 'typeorm';

/** Preserve both reconciliation and physical-return events on upgraded databases. */
export class VariantStockEventTypes20261230100000 implements MigrationInterface {
  name = 'VariantStockEventTypes20261230100000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE catalog_variant_stock_events DROP CONSTRAINT IF EXISTS "CK_variant_stock_event_type"');
    await runner.query("ALTER TABLE catalog_variant_stock_events ADD CONSTRAINT \"CK_variant_stock_event_type\" CHECK (type IN ('opening','adjustment','reservation','release','reconciliation','return'))");
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query("SELECT COUNT(*) AS count FROM catalog_variant_stock_events WHERE type = 'reconciliation'");
    if (Number(count)) throw new Error('Preserve reconciliation history before rollback');
    await runner.query('ALTER TABLE catalog_variant_stock_events DROP CONSTRAINT IF EXISTS "CK_variant_stock_event_type"');
    await runner.query("ALTER TABLE catalog_variant_stock_events ADD CONSTRAINT \"CK_variant_stock_event_type\" CHECK (type IN ('opening','adjustment','reservation','release','return'))");
  }
}
