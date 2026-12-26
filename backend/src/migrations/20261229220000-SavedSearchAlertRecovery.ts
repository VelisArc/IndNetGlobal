import { MigrationInterface, QueryRunner } from 'typeorm';

export class SavedSearchAlertRecovery20261229220000 implements MigrationInterface {
  name = 'SavedSearchAlertRecovery20261229220000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE workspace_saved_searches
      ADD COLUMN IF NOT EXISTS last_attempt_at timestamp,
      ADD COLUMN IF NOT EXISTS consecutive_failures integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS alert_generation integer NOT NULL DEFAULT 0`);
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_workspace_saved_search_attempt" ON workspace_saved_searches (alert_enabled, last_attempt_at)');
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_workspace_saved_search_rotation" ON workspace_saved_searches
      (alert_enabled, (COALESCE(last_attempt_at, last_checked_at)) ASC NULLS FIRST, id ASC)`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "IDX_workspace_saved_search_rotation"');
    await runner.query('DROP INDEX IF EXISTS "IDX_workspace_saved_search_attempt"');
    await runner.query(`ALTER TABLE workspace_saved_searches DROP COLUMN IF EXISTS last_attempt_at,
      DROP COLUMN IF EXISTS consecutive_failures, DROP COLUMN IF EXISTS alert_generation`);
  }
}
