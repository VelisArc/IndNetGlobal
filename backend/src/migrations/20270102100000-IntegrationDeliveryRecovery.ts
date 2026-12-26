import { MigrationInterface, QueryRunner } from 'typeorm';

export class IntegrationDeliveryRecovery20270102100000 implements MigrationInterface {
  name = 'IntegrationDeliveryRecovery20270102100000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE integration_deliveries
      ADD COLUMN IF NOT EXISTS available_at timestamp NOT NULL DEFAULT now(),
      ADD COLUMN IF NOT EXISTS dead_lettered_at timestamp`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_integration_delivery_available" ON integration_deliveries
      (organization_id, api_key_id, dead_lettered_at, acknowledged_at, available_at)`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM integration_deliveries WHERE dead_lettered_at IS NOT NULL OR lease_until IS NOT NULL OR (acknowledged_at IS NULL AND attempts > 0)');
    if (Number(count)) throw new Error('Preserve outstanding integration recovery state before rollback');
    await runner.query('DROP INDEX IF EXISTS "IDX_integration_delivery_available"');
    await runner.query('ALTER TABLE integration_deliveries DROP COLUMN IF EXISTS dead_lettered_at, DROP COLUMN IF EXISTS available_at');
  }
}
