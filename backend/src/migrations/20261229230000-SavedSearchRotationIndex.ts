import { MigrationInterface, QueryRunner } from 'typeorm';

export class SavedSearchRotationIndex20261229230000 implements MigrationInterface {
  name = 'SavedSearchRotationIndex20261229230000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_workspace_saved_search_rotation" ON workspace_saved_searches
      (alert_enabled, (COALESCE(last_attempt_at, last_checked_at)) ASC NULLS FIRST, id ASC)`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type === 'postgres')
      await runner.query('DROP INDEX IF EXISTS "IDX_workspace_saved_search_rotation"');
  }
}
