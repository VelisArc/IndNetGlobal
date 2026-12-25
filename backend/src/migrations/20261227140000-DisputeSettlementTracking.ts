import { MigrationInterface, QueryRunner } from 'typeorm';

export class DisputeSettlementTracking20261227140000 implements MigrationInterface {
  name = 'DisputeSettlementTracking20261227140000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE disputes ADD COLUMN IF NOT EXISTS settlement_status varchar(30) NOT NULL DEFAULT 'not_required',
      ADD COLUMN IF NOT EXISTS settlement_revision integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS settlement_history text NOT NULL DEFAULT '[]'`);
    await runner.query(`UPDATE disputes SET settlement_status = 'pending'
      WHERE status IN ('resolved','closed') AND resolution IN ('refund','replacement','repair','credit','other')
        AND settlement_status = 'not_required'`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_dispute_settlement_status" ON disputes (settlement_status, updated_at)`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    // Keep settlement evidence during rollback.
  }
}
