import { MigrationInterface, QueryRunner } from 'typeorm';

export class MarketplaceOrderRequests20261227234000 implements MigrationInterface {
  name = 'MarketplaceOrderRequests20261227234000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE marketplace_orders
      ADD COLUMN IF NOT EXISTS client_request_id varchar(36),
      ADD COLUMN IF NOT EXISTS request_fingerprint varchar(64)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_marketplace_order_request"
      ON marketplace_orders (buyer_org_id, client_request_id)`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM marketplace_orders WHERE client_request_id IS NOT NULL');
    if (Number(count)) throw new Error('Preserve order request history before rollback');
    await runner.query('DROP INDEX IF EXISTS "UQ_marketplace_order_request"');
    await runner.query('ALTER TABLE marketplace_orders DROP COLUMN IF EXISTS client_request_id, DROP COLUMN IF EXISTS request_fingerprint');
  }
}
