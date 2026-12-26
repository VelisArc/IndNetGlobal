import { MigrationInterface, QueryRunner } from 'typeorm';

export class AccountLifecycleReminders20261228180000 implements MigrationInterface {
  name = 'AccountLifecycleReminders20261228180000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(
      'ALTER TABLE "auth_account_deletion_requests" ADD COLUMN IF NOT EXISTS "grace_reminder_sent_at" timestamp NULL',
    );
    await runner.query(
      'ALTER TABLE "auth_account_deletion_requests" ADD COLUMN IF NOT EXISTS "purge_reminder_sent_at" timestamp NULL',
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(
      'ALTER TABLE "auth_account_deletion_requests" DROP COLUMN IF EXISTS "purge_reminder_sent_at"',
    );
    await runner.query(
      'ALTER TABLE "auth_account_deletion_requests" DROP COLUMN IF EXISTS "grace_reminder_sent_at"',
    );
  }
}
