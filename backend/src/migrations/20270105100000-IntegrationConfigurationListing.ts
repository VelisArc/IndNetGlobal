import { MigrationInterface, QueryRunner } from 'typeorm';

export class IntegrationConfigurationListing20270105100000 implements MigrationInterface {
  name = 'IntegrationConfigurationListing20270105100000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_integration_subscription_listing" ON integration_subscriptions (organization_id, created_at, id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_api_keys_workspace_listing" ON api_keys (organization_id, key_scope, created_at, id)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "IDX_api_keys_workspace_listing"');
    await runner.query('DROP INDEX IF EXISTS "IDX_integration_subscription_listing"');
  }
}
