import { MigrationInterface, QueryRunner } from 'typeorm';

export class DocumentRevisionRequests20261227170000 implements MigrationInterface {
  name = 'DocumentRevisionRequests20261227170000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE document_versions ADD COLUMN IF NOT EXISTS client_request_id uuid, ADD COLUMN IF NOT EXISTS file_sha256 varchar(64)');
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_document_version_request" ON document_versions (document_id, client_request_id)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM document_versions WHERE client_request_id IS NOT NULL');
    if (Number(count)) throw new Error('Revision request history cannot be removed');
    await runner.query('DROP INDEX IF EXISTS "UQ_document_version_request"');
    await runner.query('ALTER TABLE document_versions DROP COLUMN IF EXISTS client_request_id, DROP COLUMN IF EXISTS file_sha256');
  }
}
