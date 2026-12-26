import { MigrationInterface, QueryRunner } from 'typeorm';

export class ChatDraftAttachments20270102100000 implements MigrationInterface {
  name = 'ChatDraftAttachments20270102100000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE chat_message_drafts ADD COLUMN IF NOT EXISTS attachments text');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query("SELECT count(*) FROM chat_message_drafts WHERE attachments IS NOT NULL AND attachments <> '[]'");
    if (Number(count)) throw new Error('Send or remove attachment drafts before rollback');
    await runner.query('ALTER TABLE chat_message_drafts DROP COLUMN IF EXISTS attachments');
  }
}
