import { MigrationInterface, QueryRunner } from 'typeorm';

/** Signing key storage and indexes for scheduled custom REST deliveries. */
export class IntegrationScheduledSync20261201100000
  implements MigrationInterface
{
  name = 'IntegrationScheduledSync20261201100000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    const table = await queryRunner.hasTable('integration_connections');
    if (!table) return;
    await queryRunner.query(`
      ALTER TABLE integration_connections
      ADD COLUMN IF NOT EXISTS signing_secret_encrypted text NOT NULL DEFAULT ''
    `);
    await queryRunner.query(`
      ALTER TABLE integration_connections
      ADD COLUMN IF NOT EXISTS signing_secret_preview varchar(24) NOT NULL DEFAULT ''
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_integration_sched_due"
      ON integration_connections (last_run_at, created_at)
      WHERE auto_sync = true AND status = 'active' AND connector_key = 'custom_rest'
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(
      'DROP INDEX IF EXISTS "IDX_integration_sched_due"',
    );
    if (!(await queryRunner.hasTable('integration_connections'))) return;
    await queryRunner.query(`
      ALTER TABLE integration_connections
      DROP COLUMN IF EXISTS signing_secret_preview
    `);
    await queryRunner.query(`
      ALTER TABLE integration_connections
      DROP COLUMN IF EXISTS signing_secret_encrypted
    `);
  }
}
