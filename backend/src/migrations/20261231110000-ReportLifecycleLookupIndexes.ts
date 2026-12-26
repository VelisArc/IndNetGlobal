import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReportLifecycleLookupIndexes20261231110000 implements MigrationInterface {
  name = 'ReportLifecycleLookupIndexes20261231110000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_report_schedule_definition" ON analytics_report_schedules (organization_id, definition_id, archived)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_report_schedule_snapshot" ON analytics_report_schedule_runs (organization_id, snapshot_id)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "IDX_report_schedule_snapshot"');
    await runner.query('DROP INDEX IF EXISTS "IDX_report_schedule_definition"');
  }
}
