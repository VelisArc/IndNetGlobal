import { MigrationInterface, QueryRunner } from 'typeorm';

export class UniqueQuotePurchaseOrder20261226110000 implements MigrationInterface {
  name = 'UniqueQuotePurchaseOrder20261226110000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    // Resolve historical duplicate POs before applying this constraint.
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_procurement_po_quote"
      ON procurement_purchase_orders (organization_id, quote_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "UQ_procurement_po_quote"');
  }
}
