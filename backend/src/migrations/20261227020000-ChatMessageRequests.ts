import { MigrationInterface, QueryRunner } from 'typeorm';

export class ChatMessageRequests20261227020000 implements MigrationInterface {
  name = 'ChatMessageRequests20261227020000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE chat_messages
      ADD COLUMN IF NOT EXISTS client_request_id uuid,
      ADD COLUMN IF NOT EXISTS request_hash varchar(64)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_chat_message_client_request"
      ON chat_messages (conversation_id, sender_id, client_request_id)`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "UQ_chat_message_client_request"');
    await runner.query('ALTER TABLE chat_messages DROP COLUMN IF EXISTS client_request_id, DROP COLUMN IF EXISTS request_hash');
  }
}
