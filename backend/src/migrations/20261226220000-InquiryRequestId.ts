import { MigrationInterface, QueryRunner } from 'typeorm';

export class InquiryRequestId20261226220000 implements MigrationInterface {
  name = 'InquiryRequestId20261226220000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE inquiries
      ADD COLUMN IF NOT EXISTS client_request_id uuid,
      ADD COLUMN IF NOT EXISTS request_hash varchar(64)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inquiry_buyer_request"
      ON inquiries (buyer_org_id, client_request_id)`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "UQ_inquiry_buyer_request"');
    await runner.query('ALTER TABLE inquiries DROP COLUMN IF EXISTS client_request_id, DROP COLUMN IF EXISTS request_hash');
  }
}
