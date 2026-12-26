import { MigrationInterface, QueryRunner } from 'typeorm';

export class ShipmentCarrierIntegrations20261227230000 implements MigrationInterface {
  name = 'ShipmentCarrierIntegrations20261227230000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS shipment_carrier_integrations (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      carrier varchar(100) NOT NULL, secret_hash varchar(64) NOT NULL, created_by varchar NOT NULL,
      revoked_at timestamp, created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_carrier_integration_org" ON shipment_carrier_integrations (organization_id)');
    await runner.query(`CREATE TABLE IF NOT EXISTS shipment_carrier_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      integration_id varchar NOT NULL, shipment_id varchar NOT NULL, event_id varchar(150) NOT NULL,
      request_hash varchar(64) NOT NULL, status varchar(50) NOT NULL, created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_carrier_event_request" ON shipment_carrier_events (integration_id, event_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_carrier_event_shipment" ON shipment_carrier_events (organization_id, shipment_id)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM shipment_carrier_events');
    if (Number(count)) throw new Error('Export carrier event history before rollback');
    await runner.query('DROP TABLE IF EXISTS shipment_carrier_events');
    await runner.query('DROP TABLE IF EXISTS shipment_carrier_integrations');
  }
}
