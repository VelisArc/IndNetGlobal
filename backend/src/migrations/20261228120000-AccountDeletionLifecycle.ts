import { MigrationInterface, QueryRunner } from 'typeorm';

export class AccountDeletionLifecycle20261228120000 implements MigrationInterface {
  name = 'AccountDeletionLifecycle20261228120000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(
      'ALTER TABLE "iam_users" ADD COLUMN IF NOT EXISTS "deletion_requested_at" timestamp NULL',
    );
    await runner.query(
      'ALTER TABLE "iam_users" ADD COLUMN IF NOT EXISTS "deactivated_at" timestamp NULL',
    );
    await runner.query(
      'ALTER TABLE "iam_users" ADD COLUMN IF NOT EXISTS "scheduled_deletion_at" timestamp NULL',
    );
    await runner.query(
      'ALTER TABLE "iam_users" ADD COLUMN IF NOT EXISTS "deletion_applied_at" timestamp NULL',
    );
    await runner.query(
      'ALTER TABLE "iam_users" ADD COLUMN IF NOT EXISTS "permanent_purge_at" timestamp NULL',
    );
    await runner.query(
      'ALTER TABLE "iam_users" ADD COLUMN IF NOT EXISTS "deletion_reason" character varying(255) NULL',
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS "auth_account_deletion_requests" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" character varying(64) NOT NULL,
        "organization_id" character varying(64) NULL,
        "email" character varying(255) NOT NULL,
        "purpose" character varying(24) NOT NULL DEFAULT 'deletion',
        "status" character varying(40) NOT NULL DEFAULT 'otp_sent',
        "otp_hash" character varying(128) NULL,
        "otp_attempts" integer NOT NULL DEFAULT 0,
        "otp_expires_at" timestamp NULL,
        "otp_verified_at" timestamp NULL,
        "reason" character varying(255) NULL,
        "feedback" text NULL,
        "org_status_before_deletion" character varying(40) NULL,
        "org_deactivated_with_user" boolean NOT NULL DEFAULT false,
        "requested_ip" character varying(64) NULL,
        "requested_user_agent" text NULL,
        "scheduled_deletion_at" timestamp NULL,
        "deletion_applied_at" timestamp NULL,
        "permanent_purge_at" timestamp NULL,
        "restored_at" timestamp NULL,
        "restored_by_user_id" character varying(64) NULL,
        "support_note" text NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_auth_account_deletion_requests" PRIMARY KEY ("id")
      )
    `);

    await runner.query(
      'CREATE INDEX IF NOT EXISTS "idx_acct_del_user_created" ON "auth_account_deletion_requests" ("user_id", "created_at")',
    );
    await runner.query(
      'CREATE INDEX IF NOT EXISTS "idx_acct_del_email" ON "auth_account_deletion_requests" ("email")',
    );
    await runner.query(
      'CREATE INDEX IF NOT EXISTS "idx_acct_del_status_sched" ON "auth_account_deletion_requests" ("status", "scheduled_deletion_at")',
    );
    await runner.query(
      'CREATE INDEX IF NOT EXISTS "idx_acct_del_status_purge" ON "auth_account_deletion_requests" ("status", "permanent_purge_at")',
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query('DROP TABLE IF EXISTS "auth_account_deletion_requests"');
    await runner.query(
      'ALTER TABLE "iam_users" DROP COLUMN IF EXISTS "deletion_reason"',
    );
    await runner.query(
      'ALTER TABLE "iam_users" DROP COLUMN IF EXISTS "permanent_purge_at"',
    );
    await runner.query(
      'ALTER TABLE "iam_users" DROP COLUMN IF EXISTS "deletion_applied_at"',
    );
    await runner.query(
      'ALTER TABLE "iam_users" DROP COLUMN IF EXISTS "scheduled_deletion_at"',
    );
    await runner.query(
      'ALTER TABLE "iam_users" DROP COLUMN IF EXISTS "deactivated_at"',
    );
    await runner.query(
      'ALTER TABLE "iam_users" DROP COLUMN IF EXISTS "deletion_requested_at"',
    );
  }
}
