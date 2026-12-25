import { MigrationInterface, QueryRunner } from 'typeorm';

export class ChatReadCursor20261227130000 implements MigrationInterface {
  name = 'ChatReadCursor20261227130000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE chat_participants ADD COLUMN IF NOT EXISTS last_read_message_id uuid');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_chat_message_cursor" ON chat_messages (conversation_id, created_at, id)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "IDX_chat_message_cursor"');
    await runner.query('ALTER TABLE chat_participants DROP COLUMN IF EXISTS last_read_message_id');
  }
}
