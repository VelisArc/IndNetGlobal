import { MigrationInterface, QueryRunner } from 'typeorm';

export class AuditChecksumVersion20261226210000 implements MigrationInterface {
  name = 'AuditChecksumVersion20261226210000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE audit_integrity_checkpoints ADD COLUMN IF NOT EXISTS checksum_version integer NOT NULL DEFAULT 1');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_audit_org_time_id" ON audit_logs (organization_id, created_at, id)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "IDX_audit_org_time_id"');
    await runner.query('ALTER TABLE audit_integrity_checkpoints DROP COLUMN IF EXISTS checksum_version');
  }
}
