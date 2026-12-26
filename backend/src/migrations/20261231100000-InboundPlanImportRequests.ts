import { MigrationInterface, QueryRunner } from 'typeorm';

export class InboundPlanImportRequests20261231100000 implements MigrationInterface {
  name = 'InboundPlanImportRequests20261231100000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('CREATE TABLE IF NOT EXISTS inventory_inbound_plan_imports (id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL, client_request_id uuid NOT NULL, request_fingerprint varchar(64) NOT NULL, created_by uuid NOT NULL, result text, created_at timestamp NOT NULL DEFAULT now())');
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inbound_plan_import_request" ON inventory_inbound_plan_imports (organization_id, client_request_id)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM inventory_inbound_plan_imports');
    if (Number(count)) throw new Error('Preserve inbound import request history before rollback');
    await runner.query('DROP TABLE IF EXISTS inventory_inbound_plan_imports');
  }
}
