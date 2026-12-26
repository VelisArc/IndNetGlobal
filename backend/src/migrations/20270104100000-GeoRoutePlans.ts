import { MigrationInterface, QueryRunner } from 'typeorm';

export class GeoRoutePlans20270104100000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS geo_route_plans (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      client_request_id varchar(36) NOT NULL, request_hash varchar(64) NOT NULL, name varchar(160) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
      snapshot text NOT NULL, version integer NOT NULL DEFAULT 1 CHECK (version > 0),
      created_by varchar NOT NULL, updated_by varchar NOT NULL,
      created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_geo_route_plans_request" ON geo_route_plans (organization_id, client_request_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_geo_route_plans_org_updated" ON geo_route_plans (organization_id, updated_at)');
    await runner.query(`CREATE TABLE IF NOT EXISTS geo_route_plan_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), plan_id uuid NOT NULL REFERENCES geo_route_plans(id) ON DELETE RESTRICT,
      actor_id varchar NOT NULL, kind varchar(20) NOT NULL, plan_version integer NOT NULL,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_geo_route_plan_events_version" ON geo_route_plan_events (plan_id, plan_version)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_geo_route_plan_events_history" ON geo_route_plan_events (plan_id, created_at)');
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT count(*) FROM geo_route_plans');
    if (Number(count)) throw new Error('Preserve route plan history before rollback');
    await runner.query('DROP TABLE IF EXISTS geo_route_plan_events');
    await runner.query('DROP TABLE IF EXISTS geo_route_plans');
  }
}
