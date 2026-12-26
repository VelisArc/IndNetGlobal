import { MigrationInterface, QueryRunner } from 'typeorm';
export class ChatDrafts20261228003000 implements MigrationInterface {
  name = 'ChatDrafts20261228003000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS chat_message_drafts (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), conversation_id uuid NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES iam_users(id) ON DELETE CASCADE, content text NOT NULL, request_id uuid NOT NULL,
      revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
      updated_at timestamp NOT NULL DEFAULT now())`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_chat_draft_owner" ON chat_message_drafts (conversation_id, user_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_chat_draft_user" ON chat_message_drafts (user_id, updated_at)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT count(*) FROM chat_message_drafts');
    if (Number(count)) throw new Error('Remove or export saved drafts before rollback');
    await runner.query('DROP TABLE IF EXISTS chat_message_drafts');
  }
}
