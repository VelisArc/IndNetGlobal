import { MigrationInterface, QueryRunner } from 'typeorm';

/** Durable retry schedule for outbound webhook deliveries. */
export class WebhookDeliveryRetrySchedule20261129230200
  implements MigrationInterface
{
  name = 'WebhookDeliveryRetrySchedule20261129230200';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(
      `ALTER TABLE workspace_webhook_deliveries
       ADD COLUMN IF NOT EXISTS next_attempt_at timestamp`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_webhook_deliveries_retry"
       ON workspace_webhook_deliveries (status, next_attempt_at)
       WHERE status IN ('pending', 'failed')`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(
      'DROP INDEX IF EXISTS "IDX_webhook_deliveries_retry"',
    );
    await runner.query(
      'ALTER TABLE workspace_webhook_deliveries DROP COLUMN IF EXISTS next_attempt_at',
    );
  }
}
