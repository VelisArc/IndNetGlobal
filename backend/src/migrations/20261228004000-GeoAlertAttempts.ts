import { MigrationInterface, QueryRunner } from 'typeorm';

export class GeoAlertAttempts20261228004000 implements MigrationInterface {
  name = 'GeoAlertAttempts20261228004000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE geo_saved_searches ADD COLUMN IF NOT EXISTS last_attempt_at timestamp, ADD COLUMN IF NOT EXISTS consecutive_failures integer NOT NULL DEFAULT 0');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_geo_alert_attempt" ON geo_saved_searches (alert_enabled, last_attempt_at, last_checked_at)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "IDX_geo_alert_attempt"');
    await runner.query('ALTER TABLE geo_saved_searches DROP COLUMN IF EXISTS last_attempt_at, DROP COLUMN IF EXISTS consecutive_failures');
  }
}
