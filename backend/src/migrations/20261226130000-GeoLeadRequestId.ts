import { MigrationInterface, QueryRunner } from 'typeorm';

export class GeoLeadRequestId20261226130000 implements MigrationInterface {
  name = 'GeoLeadRequestId20261226130000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(
      'ALTER TABLE geo_leads ADD COLUMN IF NOT EXISTS client_request_id varchar(36)',
    );
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_geo_lead_request"
      ON geo_leads (geo_listing_id, client_request_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "UQ_geo_lead_request"');
    await runner.query(
      'ALTER TABLE geo_leads DROP COLUMN IF EXISTS client_request_id',
    );
  }
}
