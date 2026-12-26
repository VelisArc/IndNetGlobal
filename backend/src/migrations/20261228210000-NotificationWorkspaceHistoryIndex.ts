import { MigrationInterface, QueryRunner } from 'typeorm';

export class NotificationWorkspaceHistoryIndex20261228210000 implements MigrationInterface {
  name = 'NotificationWorkspaceHistoryIndex20261228210000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_notification_delivery_workspace_history"
      ON notification_delivery_jobs (recipient_org_id, created_at, id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type === 'postgres')
      await runner.query('DROP INDEX IF EXISTS "IDX_notification_delivery_workspace_history"');
  }
}
