import { MigrationInterface, QueryRunner } from 'typeorm';

export class ShipmentIncidents20261226190000 implements MigrationInterface {
  name = 'ShipmentIncidents20261226190000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS shipment_incidents (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      shipment_id varchar(36) NOT NULL, type varchar(20) NOT NULL, status varchar(20) NOT NULL DEFAULT 'open',
      description text NOT NULL, assignee_id varchar(36), created_by varchar(36) NOT NULL, resolution text,
      resolved_at timestamp, version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_shipment_incidents_workspace"
      ON shipment_incidents (organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_shipment_incidents_shipment"
      ON shipment_incidents (shipment_id, created_at)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_shipment_incidents_active"
      ON shipment_incidents (shipment_id, type) WHERE status IN ('open', 'investigating')`);
    await runner.query(`CREATE TABLE IF NOT EXISTS shipment_incident_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      incident_id varchar(36) NOT NULL, actor_id varchar(36) NOT NULL, kind varchar(30) NOT NULL,
      note text NOT NULL, changes text, created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_shipment_incident_events"
      ON shipment_incident_events (organization_id, incident_id, created_at)`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS shipment_incident_events');
    await runner.query('DROP TABLE IF EXISTS shipment_incidents');
  }
}
