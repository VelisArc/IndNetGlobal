import { MigrationInterface, QueryRunner } from 'typeorm';

/** A resolved case remains open for order-level deduplication until fulfillment is confirmed. */
export class DisputeUnfinishedOrder20261227190000 implements MigrationInterface {
  name = 'DisputeUnfinishedOrder20261227190000';

  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const duplicates = await runner.query(`SELECT order_id, COUNT(*) AS count FROM disputes
      WHERE status IN ('open', 'seller_responded', 'under_review')
         OR settlement_status IN ('pending', 'submitted', 'challenged')
      GROUP BY order_id HAVING COUNT(*) > 1 LIMIT 1`);
    if (duplicates.length) {
      throw new Error('Multiple unfinished disputes exist for an order. Reconcile cases before applying the unfinished-order index.');
    }
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_disputes_unfinished_order" ON disputes (order_id)
      WHERE status IN ('open', 'seller_responded', 'under_review')
         OR settlement_status IN ('pending', 'submitted', 'challenged')`);
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type === 'postgres')
      await runner.query('DROP INDEX IF EXISTS "UQ_disputes_unfinished_order"');
  }
}
