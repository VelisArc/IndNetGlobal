import { MigrationInterface, QueryRunner } from 'typeorm';

export class MarketplaceOrderVariants20261227233000 implements MigrationInterface {
  name = 'MarketplaceOrderVariants20261227233000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE marketplace_orders
      ADD COLUMN IF NOT EXISTS variant_id varchar,
      ADD COLUMN IF NOT EXISTS variant_name varchar(150)`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM marketplace_orders WHERE variant_id IS NOT NULL');
    if (Number(count)) throw new Error('Export variant order history before rollback');
    await runner.query('ALTER TABLE marketplace_orders DROP COLUMN IF EXISTS variant_id, DROP COLUMN IF EXISTS variant_name');
  }
}
