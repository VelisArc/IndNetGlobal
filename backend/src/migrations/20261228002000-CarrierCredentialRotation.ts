import { MigrationInterface, QueryRunner } from 'typeorm';

export class CarrierCredentialRotation20261228002000 implements MigrationInterface {
  name = 'CarrierCredentialRotation20261228002000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE shipment_carrier_integrations ADD COLUMN IF NOT EXISTS expires_at timestamp, ADD COLUMN IF NOT EXISTS rotation_parent_id uuid, ADD COLUMN IF NOT EXISTS rotation_root_id uuid');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_carrier_rotation_root" ON shipment_carrier_integrations (rotation_root_id)');
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_carrier_rotation_parent" ON shipment_carrier_integrations (rotation_parent_id)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT count(*) FROM shipment_carrier_integrations WHERE rotation_parent_id IS NOT NULL');
    if (Number(count)) throw new Error('Carrier rotation history must be retained');
    await runner.query('DROP INDEX IF EXISTS "UQ_carrier_rotation_parent"');
    await runner.query('DROP INDEX IF EXISTS "IDX_carrier_rotation_root"');
    await runner.query('ALTER TABLE shipment_carrier_integrations DROP COLUMN IF EXISTS rotation_root_id, DROP COLUMN IF EXISTS rotation_parent_id, DROP COLUMN IF EXISTS expires_at');
  }
}
