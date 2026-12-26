import { MigrationInterface, QueryRunner } from 'typeorm';

export class IntegrationDeliveries20270101090000 implements MigrationInterface {
  name = 'IntegrationDeliveries20270101090000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS integration_subscriptions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      api_key_id uuid NOT NULL, topic varchar(30) NOT NULL, enabled boolean NOT NULL DEFAULT true,
      created_by uuid NOT NULL, created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_integration_subscription_key_topic" ON integration_subscriptions (organization_id, api_key_id, topic)');
    await runner.query(`CREATE TABLE IF NOT EXISTS integration_deliveries (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      subscription_id uuid NOT NULL REFERENCES integration_subscriptions(id), api_key_id uuid NOT NULL,
      audit_event_id uuid NOT NULL, topic varchar(30) NOT NULL, action varchar(100) NOT NULL,
      resource_type varchar(100) NOT NULL, resource_id varchar(255) NOT NULL, occurred_at timestamp NOT NULL,
      attempts integer NOT NULL DEFAULT 0, lease_token uuid, lease_until timestamp, acknowledged_at timestamp,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_integration_delivery_event" ON integration_deliveries (subscription_id, audit_event_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_integration_delivery_pending" ON integration_deliveries (organization_id, api_key_id, acknowledged_at, lease_until)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_integration_delivery_retention" ON integration_deliveries (acknowledged_at, id)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM integration_deliveries');
    const [{ subscriptions }] = await runner.query('SELECT COUNT(*) AS subscriptions FROM integration_subscriptions');
    if (Number(count) || Number(subscriptions)) throw new Error('Preserve integration delivery history before rollback');
    await runner.query('DROP TABLE IF EXISTS integration_deliveries');
    await runner.query('DROP TABLE IF EXISTS integration_subscriptions');
  }
}
