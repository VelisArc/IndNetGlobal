import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Enterprise Integrations Hub — connector registry, encrypted credentials and
 * the sync-run delivery ledger.
 */
export class IntegrationsHub20261130200000 implements MigrationInterface {
  name = 'IntegrationsHub20261130200000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS integration_connections (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      connector_key varchar(40) NOT NULL,
      name varchar(160) NOT NULL,
      category varchar(24) NOT NULL DEFAULT 'custom',
      direction varchar(16) NOT NULL DEFAULT 'outbound',
      status varchar(16) NOT NULL DEFAULT 'active',
      settings text NOT NULL DEFAULT '{}',
      credentials_encrypted text NOT NULL DEFAULT '',
      credential_preview varchar(24) NOT NULL DEFAULT '',
      auto_sync boolean NOT NULL DEFAULT false,
      last_run_id uuid,
      last_run_at timestamp,
      last_error text,
      failure_count integer NOT NULL DEFAULT 0,
      created_by uuid,
      created_by_name varchar(200) NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_integration_conn_category" CHECK (category IN ('accounting','erp','crm','logistics','payments','custom')),
      CONSTRAINT "CHK_integration_conn_direction" CHECK (direction IN ('outbound','inbound','bidirectional')),
      CONSTRAINT "CHK_integration_conn_status" CHECK (status IN ('active','paused','error'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_integration_connection_key" ON integration_connections (organization_id, connector_key, name)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_integration_conns_org_status" ON integration_connections (organization_id, status, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS integration_sync_runs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      connection_id uuid NOT NULL REFERENCES integration_connections(id) ON DELETE CASCADE,
      connection_name varchar(160) NOT NULL DEFAULT '',
      run_type varchar(24) NOT NULL DEFAULT 'manual',
      status varchar(16) NOT NULL DEFAULT 'running',
      direction varchar(16) NOT NULL DEFAULT 'outbound',
      records_processed integer NOT NULL DEFAULT 0,
      records_failed integer NOT NULL DEFAULT 0,
      http_status integer,
      duration_ms integer,
      error_summary text,
      initiated_by uuid,
      initiated_by_name varchar(200) NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_integration_run_type" CHECK (run_type IN ('test','manual','scheduled')),
      CONSTRAINT "CHK_integration_run_status" CHECK (status IN ('running','succeeded','failed'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_integration_runs_conn" ON integration_sync_runs (organization_id, connection_id, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS integration_sync_runs');
    await runner.query('DROP TABLE IF EXISTS integration_connections');
  }
}