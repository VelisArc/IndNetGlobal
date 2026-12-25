import { MigrationInterface, QueryRunner } from 'typeorm';

export class ShipmentIncidentDeadlines20261227010000 implements MigrationInterface {
  name = 'ShipmentIncidentDeadlines20261227010000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE shipment_incidents ADD COLUMN IF NOT EXISTS due_at timestamp,
      ADD COLUMN IF NOT EXISTS overdue_notified_at timestamp`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_shipment_incidents_due"
      ON shipment_incidents (status, due_at, overdue_notified_at)`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "IDX_shipment_incidents_due"');
    await runner.query('ALTER TABLE shipment_incidents DROP COLUMN IF EXISTS overdue_notified_at, DROP COLUMN IF EXISTS due_at');
  }
}
