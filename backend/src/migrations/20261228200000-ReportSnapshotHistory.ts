import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReportSnapshotHistory20261228200000 implements MigrationInterface {
  name = 'ReportSnapshotHistory20261228200000';

  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE analytics_reports ADD COLUMN IF NOT EXISTS definition_id uuid');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_analytics_report_definition_history" ON analytics_reports (organization_id, definition_id, created_at)');
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM analytics_reports WHERE definition_id IS NOT NULL');
    if (Number(count)) throw new Error('Preserve report snapshot links before rollback');
    await runner.query('DROP INDEX IF EXISTS "IDX_analytics_report_definition_history"');
    await runner.query('ALTER TABLE analytics_reports DROP COLUMN IF EXISTS definition_id');
  }
}
