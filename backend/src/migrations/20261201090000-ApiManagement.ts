import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * API Management: API keys, versions, documentation.
 */
export class ApiManagement20261201090000 implements MigrationInterface {
  name = 'ApiManagement20261201090000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS api_management_keys (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(200) NOT NULL,
      key_prefix varchar(20) NOT NULL,
      key_hash varchar(128) NOT NULL,
      key_secret_encrypted text,
      scopes jsonb NOT NULL DEFAULT '[]'::jsonb,
      allowed_ips jsonb NOT NULL DEFAULT '[]'::jsonb,
      rate_limit_per_minute integer NOT NULL DEFAULT 120,
      status varchar(20) NOT NULL DEFAULT 'active',
      total_requests integer NOT NULL DEFAULT 0,
      last_used_at timestamp,
      expires_at timestamp,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_api_key_prefix" ON api_management_keys (key_prefix)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_api_key_org_status" ON api_management_keys (organization_id, status)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS api_versions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      version varchar(20) NOT NULL,
      description text NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'draft',
      openapi_spec text,
      changelog jsonb NOT NULL DEFAULT '{}'::jsonb,
      is_default boolean NOT NULL DEFAULT false,
      deprecated_at timestamp,
      retired_at timestamp,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_api_version" ON api_versions (version)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_api_version_org_status" ON api_versions (organization_id, status)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS api_docs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      title varchar(200) NOT NULL,
      content text NOT NULL,
      is_published boolean NOT NULL DEFAULT false,
      view_count integer NOT NULL DEFAULT 0,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_api_doc_org_published" ON api_docs (organization_id, is_published)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS api_docs');
    await runner.query('DROP TABLE IF EXISTS api_versions');
    await runner.query('DROP TABLE IF EXISTS api_management_keys');
  }
}
