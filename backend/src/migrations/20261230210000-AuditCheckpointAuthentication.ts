import { MigrationInterface, QueryRunner } from 'typeorm';

export class AuditCheckpointAuthentication20261230210000 implements MigrationInterface {
  name = 'AuditCheckpointAuthentication20261230210000';

  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE audit_integrity_checkpoints ADD COLUMN IF NOT EXISTS signature_key_id varchar(64)');
    await runner.query('ALTER TABLE audit_integrity_checkpoints ADD COLUMN IF NOT EXISTS signature_mac varchar(64)');
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM audit_integrity_checkpoints WHERE checksum_version >= 3 OR signature_key_id IS NOT NULL OR signature_mac IS NOT NULL');
    if (Number(count)) throw new Error('Signed audit checkpoints must be preserved before rollback');
    await runner.query('ALTER TABLE audit_integrity_checkpoints DROP COLUMN IF EXISTS signature_mac');
    await runner.query('ALTER TABLE audit_integrity_checkpoints DROP COLUMN IF EXISTS signature_key_id');
  }
}
