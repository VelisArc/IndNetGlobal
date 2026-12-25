import { MigrationInterface, QueryRunner } from 'typeorm';

export class SavedSearchAlerts20261227200000 implements MigrationInterface {
  name = 'SavedSearchAlerts20261227200000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE workspace_saved_searches
      ADD COLUMN IF NOT EXISTS alert_enabled boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS last_checked_at timestamp,
      ADD COLUMN IF NOT EXISTS last_result_keys text`);
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_workspace_saved_search_alert" ON workspace_saved_searches (alert_enabled, last_checked_at)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM workspace_saved_searches WHERE alert_enabled = true');
    if (Number(count)) throw new Error('Disable saved search alerts before rollback');
    await runner.query('DROP INDEX IF EXISTS "IDX_workspace_saved_search_alert"');
    await runner.query(`ALTER TABLE workspace_saved_searches DROP COLUMN IF EXISTS alert_enabled,
      DROP COLUMN IF EXISTS last_checked_at, DROP COLUMN IF EXISTS last_result_keys`);
  }
}
