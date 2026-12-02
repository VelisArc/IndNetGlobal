import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Security Center: MFA settings, trusted devices, security events, API sessions.
 */
export class SecurityCenter20261201040000 implements MigrationInterface {
  name = 'SecurityCenter20261201040000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS mfa_settings (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      user_id uuid NOT NULL,
      method varchar(20) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'disabled',
      secret text,
      phone varchar(20),
      email varchar(255),
      recovery_codes jsonb NOT NULL DEFAULT '[]'::jsonb,
      verified_at timestamp,
      last_used_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_mfa_org_user" ON mfa_settings (organization_id, user_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS trusted_devices (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      user_id uuid NOT NULL,
      device_fingerprint varchar(128) NOT NULL,
      device_name varchar(200),
      ip_address varchar(100),
      user_agent text,
      trust_level varchar(20) NOT NULL DEFAULT 'trusted',
      last_seen_at timestamp,
      expires_at timestamp,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_trusted_device_fingerprint" ON trusted_devices (device_fingerprint)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_trusted_device_org_user" ON trusted_devices (organization_id, user_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS security_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      user_id uuid,
      event_type varchar(80) NOT NULL,
      severity varchar(40) NOT NULL,
      description text NOT NULL,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      ip_address varchar(100),
      user_agent text,
      is_resolved boolean NOT NULL DEFAULT false,
      resolved_by uuid,
      resolved_at timestamp,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_security_event_org_type" ON security_events (organization_id, event_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_security_event_org_created" ON security_events (organization_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_security_event_user_created" ON security_events (user_id, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS api_sessions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      user_id uuid NOT NULL,
      session_token varchar(255) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'active',
      ip_address varchar(100),
      user_agent text,
      device_fingerprint varchar(128),
      expires_at timestamp NOT NULL,
      last_activity_at timestamp,
      mfa_verified boolean NOT NULL DEFAULT false,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_api_session_token" ON api_sessions (session_token)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_api_session_org_user" ON api_sessions (organization_id, user_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_api_session_expires" ON api_sessions (expires_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS api_sessions');
    await runner.query('DROP TABLE IF EXISTS security_events');
    await runner.query('DROP TABLE IF EXISTS trusted_devices');
    await runner.query('DROP TABLE IF EXISTS mfa_settings');
  }
}
