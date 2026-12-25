import { MigrationInterface, QueryRunner } from 'typeorm';

export class GeoSearchAlerts20261226140000 implements MigrationInterface {
  name = 'GeoSearchAlerts20261226140000';
  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE geo_saved_searches ADD COLUMN IF NOT EXISTS alert_enabled boolean NOT NULL DEFAULT false');
    await runner.query('ALTER TABLE geo_saved_searches ADD COLUMN IF NOT EXISTS last_checked_at timestamp');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_geo_search_alert_due" ON geo_saved_searches (alert_enabled, last_checked_at)');
  }
  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "IDX_geo_search_alert_due"');
    await runner.query('ALTER TABLE geo_saved_searches DROP COLUMN IF EXISTS last_checked_at');
    await runner.query('ALTER TABLE geo_saved_searches DROP COLUMN IF EXISTS alert_enabled');
  }
}
