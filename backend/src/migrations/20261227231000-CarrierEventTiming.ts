import { MigrationInterface, QueryRunner } from 'typeorm';

export class CarrierEventTiming20261227231000 implements MigrationInterface {
  name = 'CarrierEventTiming20261227231000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE shipment_carrier_events
      ADD COLUMN IF NOT EXISTS outcome varchar(20) NOT NULL DEFAULT 'applied',
      ADD COLUMN IF NOT EXISTS occurred_at timestamp`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query(
      "SELECT COUNT(*) AS count FROM shipment_carrier_events WHERE outcome <> 'applied' OR occurred_at IS NOT NULL",
    );
    if (Number(count)) throw new Error('Export carrier event timing before rollback');
    await runner.query('ALTER TABLE shipment_carrier_events DROP COLUMN IF EXISTS outcome, DROP COLUMN IF EXISTS occurred_at');
  }
}
