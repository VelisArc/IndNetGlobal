import { MigrationInterface, QueryRunner } from 'typeorm';

export class IntegrationDeliveryHistory20270103100000 implements MigrationInterface {
  name = 'IntegrationDeliveryHistory20270103100000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_integration_delivery_history" ON integration_deliveries
      (organization_id, subscription_id, created_at, id)`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "IDX_integration_delivery_history"');
  }
}
