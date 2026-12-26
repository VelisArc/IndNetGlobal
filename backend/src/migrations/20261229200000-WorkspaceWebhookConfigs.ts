import { MigrationInterface, QueryRunner } from 'typeorm';

export class WorkspaceWebhookConfigs20261229200000 implements MigrationInterface {
  name = 'WorkspaceWebhookConfigs20261229200000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS workspace_webhook_configs (
      organization_id varchar(64) PRIMARY KEY,
      encrypted_url text NULL,
      updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    // Removing a tombstone could silently reactivate an operator endpoint.
    const rows = await runner.query('SELECT 1 FROM workspace_webhook_configs LIMIT 1');
    if (rows.length) throw new Error('Remove workspace webhook configuration explicitly before rollback');
    await runner.query('DROP TABLE IF EXISTS workspace_webhook_configs');
  }
}
