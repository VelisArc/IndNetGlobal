import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Composite indexes for the queries every workspace hits on load:
 *  - audit log pages filter by organisation and order by created_at,
 *  - chat threads page by conversation and order by created_at,
 *  - the header bell counts unread notifications per user,
 *  - the audit page's per-org feed is also ordered by time.
 *
 * The existing single-column indexes force a sort after the filter; these
 * cover filter + order in one pass. Created with IF NOT EXISTS so the
 * migration is safe to re-run on a database that already has them.
 */
export class HotPathIndexes20261029120000 implements MigrationInterface {
  name = 'HotPathIndexes20261029120000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('audit_logs')) {
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_audit_logs_org_created" ON "audit_logs" ("organization_id", "created_at" DESC)`,
      );
    }
    if (await queryRunner.hasTable('chat_messages')) {
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_chat_messages_conversation_created" ON "chat_messages" ("conversation_id", "created_at" DESC)`,
      );
    }
    if (await queryRunner.hasTable('notifications')) {
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_notifications_user_unread" ON "notifications" ("user_id", "is_read", "created_at" DESC)`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_audit_logs_org_created"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_chat_messages_conversation_created"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_notifications_user_unread"`,
    );
  }
}
