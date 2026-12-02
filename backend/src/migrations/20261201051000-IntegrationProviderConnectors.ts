import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Creates the provider-backed connector store separately from the legacy
 * integration hub tables. The two APIs have different schemas and must not
 * share integration_connectors or integration_mappings.
 */
export class IntegrationProviderConnectors20261201051000
  implements MigrationInterface
{
  name = 'IntegrationProviderConnectors20261201051000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;

    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS integration_provider_connectors (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id uuid NOT NULL,
        name varchar(100) NOT NULL,
        connector_type varchar(40) NOT NULL,
        provider varchar(80) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'draft',
        config text NOT NULL DEFAULT '{}',
        encrypted_credentials text NOT NULL DEFAULT '{}',
        field_mapping text NOT NULL DEFAULT '{}',
        sync_config text NOT NULL DEFAULT '{}',
        transform_rules text NOT NULL DEFAULT '[]',
        metadata text NOT NULL DEFAULT '{}',
        last_synced_at timestamp,
        last_successful_sync_at timestamp,
        last_error text,
        consecutive_failures integer NOT NULL DEFAULT 0,
        created_by uuid,
        updated_by uuid,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_connector_org_type"
      ON integration_provider_connectors (organization_id, connector_type)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_connector_org_status"
      ON integration_provider_connectors (organization_id, status)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_connector_org_provider"
      ON integration_provider_connectors (organization_id, provider)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS integration_provider_sync_runs (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        connector_id uuid NOT NULL,
        organization_id uuid NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'idle',
        trigger varchar(20) NOT NULL DEFAULT 'manual',
        entities text NOT NULL DEFAULT '[]',
        records_processed integer NOT NULL DEFAULT 0,
        records_succeeded integer NOT NULL DEFAULT 0,
        records_failed integer NOT NULL DEFAULT 0,
        records_created integer NOT NULL DEFAULT 0,
        records_updated integer NOT NULL DEFAULT 0,
        records_deleted integer NOT NULL DEFAULT 0,
        records_skipped integer NOT NULL DEFAULT 0,
        error_message text,
        summary text NOT NULL DEFAULT '{}',
        error_details text NOT NULL DEFAULT '[]',
        started_at timestamp,
        completed_at timestamp,
        triggered_by uuid,
        created_at timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "FK_integration_provider_sync_connector"
          FOREIGN KEY (connector_id) REFERENCES integration_provider_connectors(id) ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_sync_run_connector"
      ON integration_provider_sync_runs (connector_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_sync_run_connector_status"
      ON integration_provider_sync_runs (connector_id, status)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_sync_run_started"
      ON integration_provider_sync_runs (started_at)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_sync_run_trigger"
      ON integration_provider_sync_runs (trigger)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS integration_provider_templates (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        name varchar(100) NOT NULL,
        connector_type varchar(40) NOT NULL,
        provider varchar(80) NOT NULL,
        description text NOT NULL,
        default_config text NOT NULL DEFAULT '{}',
        required_fields text NOT NULL DEFAULT '[]',
        optional_fields text NOT NULL DEFAULT '[]',
        default_field_mapping text NOT NULL DEFAULT '{}',
        default_transform_rules text NOT NULL DEFAULT '[]',
        default_sync_config text NOT NULL DEFAULT '{}',
        supported_entities text NOT NULL DEFAULT '[]',
        provider_metadata text NOT NULL DEFAULT '{}',
        is_featured boolean NOT NULL DEFAULT false,
        is_active boolean NOT NULL DEFAULT true,
        version integer NOT NULL DEFAULT 1,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_template_type"
      ON integration_provider_templates (connector_type)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_template_provider"
      ON integration_provider_templates (provider)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_template_featured"
      ON integration_provider_templates (is_featured)
    `);
    await queryRunner.query(`
      INSERT INTO integration_provider_templates
        (name, connector_type, provider, description, required_fields, supported_entities, is_featured)
      SELECT seed.name, seed.connector_type, seed.provider, seed.description,
             seed.required_fields, seed.supported_entities, seed.is_featured
      FROM (VALUES
        ('Shopify Store Connector', 'ecommerce', 'shopify', 'Sync catalog, orders, and customers from Shopify', '[{"name":"shop_domain","label":"Shop domain","type":"string","required":true},{"name":"access_token","label":"Access token","type":"password","required":true}]', '["product","category","customer","order","order_item"]', true),
        ('QuickBooks Online Connector', 'accounting', 'quickbooks', 'Sync customers, invoices, and payments from QuickBooks Online', '[{"name":"realm_id","label":"Realm ID","type":"string","required":true},{"name":"access_token","label":"Access token","type":"password","required":true}]', '["customer","invoice","payment"]', true),
        ('SAP Business One Connector', 'erp', 'sap_b1', 'Connect inventory and purchasing with SAP Business One', '[{"name":"server_url","label":"Server URL","type":"string","required":true},{"name":"database","label":"Database","type":"string","required":true},{"name":"username","label":"Username","type":"string","required":true},{"name":"password","label":"Password","type":"password","required":true}]', '["product","category","supplier","order","inventory"]', true),
        ('Salesforce CRM Connector', 'crm', 'salesforce', 'Sync Salesforce contacts, leads, and opportunities', '[{"name":"instance_url","label":"Instance URL","type":"string","required":true},{"name":"access_token","label":"Access token","type":"password","required":true}]', '["contact","lead","opportunity"]', true),
        ('HubSpot CRM Connector', 'crm', 'hubspot', 'Sync HubSpot contacts, leads, and deals', '[{"name":"access_token","label":"Private app token","type":"password","required":true}]', '["contact","lead","opportunity"]', false),
        ('Shiprocket Logistics Connector', 'logistics', 'shiprocket', 'Create and track shipments with Shiprocket', '[{"name":"email","label":"Account email","type":"string","required":true},{"name":"password","label":"Password","type":"password","required":true}]', '["order","shipment"]', true),
        ('Razorpay Payments Connector', 'payment', 'razorpay', 'Reconcile payments and refunds from Razorpay', '[{"name":"key_id","label":"Key ID","type":"string","required":true},{"name":"key_secret","label":"Key secret","type":"password","required":true}]', '["payment","invoice"]', true),
        ('Stripe Payments Connector', 'payment', 'stripe', 'Reconcile payments and refunds from Stripe', '[{"name":"secret_key","label":"Secret key","type":"password","required":true}]', '["payment","invoice"]', false)
      ) AS seed(name, connector_type, provider, description, required_fields, supported_entities, is_featured)
      WHERE NOT EXISTS (
        SELECT 1 FROM integration_provider_templates existing
        WHERE existing.connector_type = seed.connector_type AND existing.provider = seed.provider
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS integration_provider_webhooks (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        connector_id uuid NOT NULL,
        organization_id uuid NOT NULL,
        event_type varchar(100) NOT NULL,
        entity_type varchar(50) NOT NULL,
        target_url varchar(200) NOT NULL,
        headers text NOT NULL DEFAULT '{}',
        secret text NOT NULL DEFAULT '{}',
        filter text NOT NULL DEFAULT '{}',
        status varchar(20) NOT NULL DEFAULT 'active',
        consecutive_failures integer NOT NULL DEFAULT 0,
        last_triggered_at timestamp,
        last_error text,
        created_by uuid,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "FK_integration_provider_webhook_connector"
          FOREIGN KEY (connector_id) REFERENCES integration_provider_connectors(id) ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_webhook_connector"
      ON integration_provider_webhooks (connector_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_webhook_event"
      ON integration_provider_webhooks (event_type)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_webhook_status"
      ON integration_provider_webhooks (status)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS integration_provider_mappings (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        connector_id uuid NOT NULL,
        organization_id uuid NOT NULL,
        entity_type varchar(50) NOT NULL,
        external_id varchar(255) NOT NULL,
        internal_id uuid NOT NULL,
        field_values text NOT NULL DEFAULT '{}',
        last_synced_at timestamp,
        sync_status varchar(20) NOT NULL DEFAULT 'synced',
        version integer NOT NULL DEFAULT 1,
        checksum varchar(64) NOT NULL,
        metadata text NOT NULL DEFAULT '{}',
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_integration_provider_mapping"
          UNIQUE (connector_id, entity_type, external_id),
        CONSTRAINT "FK_integration_provider_mapping_connector"
          FOREIGN KEY (connector_id) REFERENCES integration_provider_connectors(id) ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_mapping_connector"
      ON integration_provider_mappings (connector_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_mapping_entity"
      ON integration_provider_mappings (entity_type)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_mapping_external"
      ON integration_provider_mappings (external_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_mapping_internal"
      ON integration_provider_mappings (internal_id)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS integration_provider_sync_logs (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        connector_id uuid NOT NULL,
        organization_id uuid NOT NULL,
        sync_run_id uuid,
        level varchar(10) NOT NULL,
        message text NOT NULL,
        entity_type varchar(50),
        entity_id varchar(255),
        details text NOT NULL DEFAULT '{}',
        created_at timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "FK_integration_provider_sync_log_connector"
          FOREIGN KEY (connector_id) REFERENCES integration_provider_connectors(id) ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_sync_log_connector"
      ON integration_provider_sync_logs (connector_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_sync_log_run"
      ON integration_provider_sync_logs (sync_run_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_sync_log_level"
      ON integration_provider_sync_logs (level)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_provider_sync_log_created"
      ON integration_provider_sync_logs (created_at)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query('DROP TABLE IF EXISTS integration_provider_sync_logs');
    await queryRunner.query('DROP TABLE IF EXISTS integration_provider_mappings');
    await queryRunner.query('DROP TABLE IF EXISTS integration_provider_webhooks');
    await queryRunner.query('DROP TABLE IF EXISTS integration_provider_templates');
    await queryRunner.query('DROP TABLE IF EXISTS integration_provider_sync_runs');
    await queryRunner.query('DROP TABLE IF EXISTS integration_provider_connectors');
  }
}
