import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Integration Connectors: connectors, sync runs, integration templates.
 */
export class IntegrationConnectors20261201050000 implements MigrationInterface {
  name = 'IntegrationConnectors20261201050000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS integration_connectors (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(100) NOT NULL,
      connector_type varchar(40) NOT NULL,
      provider varchar(80) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'draft',
      encrypted_credentials jsonb NOT NULL DEFAULT '{}'::jsonb,
      field_mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
      sync_config jsonb NOT NULL DEFAULT '{}'::jsonb,
      last_synced_at timestamp,
      last_error text,
      created_by uuid,
      updated_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_integration_connector_org_type" ON integration_connectors (organization_id, connector_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_integration_connector_org_status" ON integration_connectors (organization_id, status)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS sync_runs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      connector_id uuid NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'idle',
      records_processed integer NOT NULL DEFAULT 0,
      records_succeeded integer NOT NULL DEFAULT 0,
      records_failed integer NOT NULL DEFAULT 0,
      error_message text,
      summary jsonb NOT NULL DEFAULT '{}'::jsonb,
      started_at timestamp,
      completed_at timestamp,
      triggered_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "FK_sync_run_connector" FOREIGN KEY (connector_id) REFERENCES integration_connectors(id) ON DELETE CASCADE
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sync_run_connector" ON sync_runs (connector_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sync_run_connector_status" ON sync_runs (connector_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sync_run_started" ON sync_runs (started_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS integration_templates (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      name varchar(100) NOT NULL,
      connector_type varchar(40) NOT NULL,
      provider varchar(80) NOT NULL,
      description text NOT NULL,
      required_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
      optional_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
      default_field_mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
      is_featured boolean NOT NULL DEFAULT false,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_integration_template_type" ON integration_templates (connector_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_integration_template_featured" ON integration_templates (is_featured)`,
    );

    await runner.query(`INSERT INTO integration_templates (name, connector_type, provider, description, required_fields, optional_fields, default_field_mapping, is_featured, is_active) VALUES
    ('Shopify Store Connector', 'ecommerce', 'shopify', 'Sync products, orders and customers from Shopify', '["shop_domain","access_token"]', '[]', '{}', true, true),
    ('QuickBooks Online Connector', 'accounting', 'quickbooks', 'Sync invoices, customers and payments from QuickBooks Online', '["realm_id","access_token"]', '[]', '{}', true, true),
    ('SAP Business One Connector', 'erp', 'sap_b1', 'Connect to SAP Business One for inventory and finance', '["server_url","database","username","password"]', '[]', '{}', false, true),
    ('Salesforce CRM Connector', 'crm', 'salesforce', 'Sync leads, accounts and opportunities from Salesforce', '["access_token","instance_url"]', '[]', '{}', false, true),
    ('Razorpay Payment Connector', 'payment', 'razorpay', 'Sync payments, refunds and settlements from Razorpay', '["key_id","key_secret"]', '[]', '{}', true, true),
    ('AfterShip Logistics Connector', 'logistics', 'aftership', 'Track shipments and delivery status from AfterShip', '["api_key"]', '[]', '{}', false, true)
    ON CONFLICT DO NOTHING`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS sync_runs');
    await runner.query('DROP TABLE IF EXISTS integration_connectors');
    await runner.query('DROP TABLE IF EXISTS integration_templates');
  }
}
