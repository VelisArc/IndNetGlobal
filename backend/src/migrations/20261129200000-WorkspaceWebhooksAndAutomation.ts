import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Enterprise Outbound Webhooks & Event Delivery Ledger.
 */
export class WorkspaceWebhooksAndAutomation20261129200000
  implements MigrationInterface
{
  name = 'WorkspaceWebhooksAndAutomation20261129200000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS workspace_webhook_endpoints (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(120) NOT NULL,
      url varchar(500) NOT NULL,
      description varchar(300) NOT NULL DEFAULT '',
      signing_secret varchar(512) NOT NULL,
      secret_preview varchar(24) NOT NULL,
      events text NOT NULL DEFAULT '["*"]',
      custom_headers text NOT NULL DEFAULT '{}',
      is_active boolean NOT NULL DEFAULT true,
      failure_count integer NOT NULL DEFAULT 0,
      last_status_code integer,
      last_delivered_at timestamp,
      last_error text,
      created_by uuid,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_webhook_endpoints_org_active" ON workspace_webhook_endpoints (organization_id, is_active)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS workspace_webhook_deliveries (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      endpoint_id uuid NOT NULL REFERENCES workspace_webhook_endpoints(id) ON DELETE CASCADE,
      event_type varchar(80) NOT NULL,
      event_id uuid NOT NULL,
      payload text NOT NULL,
      status varchar(24) NOT NULL DEFAULT 'pending',
      attempt_count integer NOT NULL DEFAULT 0,
      http_status integer,
      duration_ms integer,
      response_excerpt text,
      error_message text,
      delivered_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_webhook_delivery_status" CHECK (status IN ('pending','delivered','failed','dead_letter'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_webhook_deliveries_org_created" ON workspace_webhook_deliveries (organization_id, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_webhook_deliveries_endpoint" ON workspace_webhook_deliveries (endpoint_id, created_at DESC)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS workspace_webhook_deliveries');
    await runner.query('DROP TABLE IF EXISTS workspace_webhook_endpoints');
  }
}
