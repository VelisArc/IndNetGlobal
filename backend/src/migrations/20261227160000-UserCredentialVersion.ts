import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserCredentialVersion20261227160000 implements MigrationInterface {
  name = 'UserCredentialVersion20261227160000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE iam_users ADD COLUMN IF NOT EXISTS credential_version integer NOT NULL DEFAULT 1');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE iam_users DROP COLUMN IF EXISTS credential_version');
  }
}
