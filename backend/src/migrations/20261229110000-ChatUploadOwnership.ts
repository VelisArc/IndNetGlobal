import { MigrationInterface, QueryRunner } from 'typeorm';

export class ChatUploadOwnership20261229110000 implements MigrationInterface {
  name = 'ChatUploadOwnership20261229110000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS chat_uploads (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), owner_user_id varchar NOT NULL,
      file_url varchar(255) NOT NULL, file_name varchar(255) NOT NULL,
      file_size integer NOT NULL CHECK (file_size >= 0), mime_type varchar(150) NOT NULL,
      created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_chat_upload_url" ON chat_uploads (file_url)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_chat_upload_owner" ON chat_uploads (owner_user_id, created_at)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM chat_uploads');
    if (Number(count)) throw new Error('Preserve chat upload ownership records before rollback');
    await runner.query('DROP TABLE IF EXISTS chat_uploads');
  }
}
