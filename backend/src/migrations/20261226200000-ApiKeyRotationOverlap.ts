import { MigrationInterface, QueryRunner } from 'typeorm';

export class ApiKeyRotationOverlap20261226200000 implements MigrationInterface {
  name = 'ApiKeyRotationOverlap20261226200000';
  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS previous_secret_hash varchar(64), ADD COLUMN IF NOT EXISTS previous_valid_until timestamp');
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_api_keys_previous_secret_hash" ON api_keys (previous_secret_hash)');
  }
  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "UQ_api_keys_previous_secret_hash"');
    await runner.query('ALTER TABLE api_keys DROP COLUMN IF EXISTS previous_secret_hash, DROP COLUMN IF EXISTS previous_valid_until');
  }
}
