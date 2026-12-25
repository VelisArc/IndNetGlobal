import { MigrationInterface, QueryRunner } from 'typeorm';

export class UniqueQuoteAwards20261226120000 implements MigrationInterface {
  name = 'UniqueQuoteAwards20261226120000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    // Historical double awards must be reconciled before installing these indexes.
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_procurement_quote_awarded_request"
      ON procurement_quotes (quote_request_id)
      WHERE status = 'accepted' AND quote_request_id IS NOT NULL`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_procurement_quote_awarded_inquiry"
      ON procurement_quotes (inquiry_id)
      WHERE status = 'accepted' AND inquiry_id IS NOT NULL`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "UQ_procurement_quote_awarded_inquiry"');
    await runner.query('DROP INDEX IF EXISTS "UQ_procurement_quote_awarded_request"');
  }
}
