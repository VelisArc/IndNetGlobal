import { MigrationInterface, QueryRunner } from 'typeorm';

export class RetentionSweepIndexes20261227232000 implements MigrationInterface {
  name = 'RetentionSweepIndexes20261227232000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    for (const sql of [
      'CREATE INDEX IF NOT EXISTS "IDX_retention_sessions" ON auth_sessions (expires_at, id) WHERE is_active = false',
      'CREATE INDEX IF NOT EXISTS "IDX_retention_resets" ON auth_password_resets (expires_at, id)',
      'CREATE INDEX IF NOT EXISTS "IDX_retention_verifications" ON auth_email_verifications (expires_at, id)',
      'CREATE INDEX IF NOT EXISTS "IDX_retention_delivery_logs" ON notification_delivery_logs (created_at, id)',
      `CREATE INDEX IF NOT EXISTS "IDX_retention_delivery_jobs" ON notification_delivery_jobs (completed_at, id)
        WHERE status IN ('sent','skipped','failed')`,
    ]) await runner.query(sql);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    for (const name of ['sessions', 'resets', 'verifications', 'delivery_logs', 'delivery_jobs'])
      await runner.query(`DROP INDEX IF EXISTS "IDX_retention_${name}"`);
  }
}
