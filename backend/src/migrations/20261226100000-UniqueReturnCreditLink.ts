import { MigrationInterface, QueryRunner } from 'typeorm';

export class UniqueReturnCreditLink20261226100000 implements MigrationInterface {
  name = 'UniqueReturnCreditLink20261226100000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    // Duplicate historical links require reconciliation before this index can be installed.
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inbound_rma_return_credit"
      ON inbound_rma_returns (organization_id, credit_note_invoice_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "UQ_inbound_rma_return_credit"');
  }
}
