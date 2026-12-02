import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Key Vault / Secrets Management: encryption keys, secret versions, key
 * rotations and access logs. Additive only; SQLite builds its schema from
 * the entities.
 */
export class KeyVault20261231020000 implements MigrationInterface {
  name = 'KeyVault20261231020000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS key_vault_keys (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        key_name varchar(200) NOT NULL,
        algorithm varchar(40) NOT NULL DEFAULT 'AES-256-GCM',
        wrapped_key_material text NOT NULL,
        key_encryption_key_ref varchar(100) NOT NULL,
        status varchar(32) NOT NULL DEFAULT 'active' CHECK (status IN ('active','retired','disabled','pending_rotation')),
        rotated_at timestamp without time zone,
        retired_at timestamp without time zone,
        created_by uuid NOT NULL,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_key_vault_key_name ON key_vault_keys (organization_id, key_name)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_key_vault_key_org_status ON key_vault_keys (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS key_vault_secrets (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        secret_name varchar(200) NOT NULL,
        secret_type varchar(40) NOT NULL DEFAULT 'api_key' CHECK (secret_type IN ('database_password','api_key','certificate','token','connection_string','encryption_key')),
        current_version_id uuid,
        status varchar(32) NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled','archived')),
        description text,
        created_by uuid NOT NULL,
        updated_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_key_vault_secret_name ON key_vault_secrets (organization_id, secret_name)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_key_vault_secret_org_status ON key_vault_secrets (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_key_vault_secret_org_type ON key_vault_secrets (organization_id, secret_type)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS key_vault_secret_versions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        secret_id uuid NOT NULL REFERENCES key_vault_secrets(id) ON DELETE CASCADE,
        version_number integer NOT NULL,
        encrypted_value text NOT NULL,
        encryption_key_ref varchar(100) NOT NULL,
        status varchar(32) NOT NULL DEFAULT 'previous' CHECK (status IN ('current','previous','revoked')),
        created_by uuid NOT NULL,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_key_vault_secret_version ON key_vault_secret_versions (organization_id, secret_id, version_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_key_vault_secret_version_status ON key_vault_secret_versions (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS key_vault_key_rotations (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        key_id uuid NOT NULL,
        current_version_id uuid,
        new_version_id uuid,
        status varchar(32) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','in_progress','completed','failed')),
        scheduled_at timestamp without time zone NOT NULL,
        completed_at timestamp without time zone,
        next_rotation_at timestamp without time zone,
        rotation_interval_days integer NOT NULL,
        error_message text,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_key_vault_rotation_org_key ON key_vault_key_rotations (organization_id, key_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_key_vault_rotation_org_status ON key_vault_key_rotations (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_key_vault_rotation_next ON key_vault_key_rotations (organization_id, next_rotation_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS key_vault_access_logs (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        user_id uuid NOT NULL,
        action varchar(20) NOT NULL CHECK (action IN ('read','write','delete','rotate','create')),
        key_id uuid,
        secret_id uuid,
        version_id uuid,
        ip_address varchar(45),
        user_agent text,
        success boolean NOT NULL DEFAULT true,
        error_message text,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_key_vault_access_log_org_action ON key_vault_access_logs (organization_id, action)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_key_vault_access_log_org_created ON key_vault_access_logs (organization_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_key_vault_access_log_secret ON key_vault_access_logs (organization_id, secret_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_key_vault_access_log_key ON key_vault_access_logs (organization_id, key_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'key_vault_access_logs',
      'key_vault_key_rotations',
      'key_vault_secret_versions',
      'key_vault_secrets',
      'key_vault_keys',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
