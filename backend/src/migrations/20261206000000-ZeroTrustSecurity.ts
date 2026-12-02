import { MigrationInterface, QueryRunner } from 'typeorm';

export class ZeroTrustSecurity20261206000000 implements MigrationInterface {
  name = 'ZeroTrustSecurity20261206000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sso_providers (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        provider_name VARCHAR(100) NOT NULL,
        provider_type VARCHAR(20) NOT NULL CHECK (provider_type IN ('saml','oidc','oauth2')),
        issuer_url VARCHAR(500) NOT NULL,
        metadata_url TEXT,
        metadata_xml TEXT,
        client_id TEXT,
        client_secret_encrypted TEXT,
        signing_certificate TEXT,
        encryption_certificate TEXT,
        attribute_mapping JSONB DEFAULT '{}',
        redirect_uri TEXT,
        allowed_domains JSONB DEFAULT '[]',
        auto_provision_users BOOLEAN NOT NULL DEFAULT false,
        require_email_verification BOOLEAN NOT NULL DEFAULT true,
        status VARCHAR(20) NOT NULL DEFAULT 'inactive' CHECK (status IN ('active','inactive')),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sso_providers_org ON sso_providers(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS totp_devices (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        user_id UUID NOT NULL,
        device_name VARCHAR(100) NOT NULL,
        secret_encrypted TEXT NOT NULL,
        is_verified BOOLEAN NOT NULL DEFAULT false,
        is_primary BOOLEAN NOT NULL DEFAULT false,
        status VARCHAR(30) NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('active','inactive','pending_verification')),
        failed_attempts INTEGER NOT NULL DEFAULT 0,
        last_used_at TIMESTAMPTZ,
        verified_at TIMESTAMPTZ,
        backup_codes_generated_at TIMESTAMPTZ,
        backup_codes JSONB DEFAULT '[]',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_totp_devices_user ON totp_devices(user_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS session_devices (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        user_id UUID NOT NULL,
        session_token_hash VARCHAR(255) NOT NULL,
        device_name VARCHAR(255) NOT NULL,
        device_type VARCHAR(100) NOT NULL,
        os VARCHAR(100) NOT NULL,
        browser VARCHAR(100) NOT NULL,
        ip_address VARCHAR(45) NOT NULL,
        city VARCHAR(100),
        country VARCHAR(100),
        user_agent TEXT,
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','revoked','suspicious')),
        is_trusted BOOLEAN NOT NULL DEFAULT false,
        is_current BOOLEAN NOT NULL DEFAULT false,
        last_activity_at TIMESTAMPTZ NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        revoked_at TIMESTAMPTZ,
        revoked_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_session_devices_user ON session_devices(user_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_session_devices_token ON session_devices(session_token_hash)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS breach_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        user_id UUID,
        event_type VARCHAR(50) NOT NULL CHECK (event_type IN ('brute_force','credential_stuffing','anomalous_login','impossible_travel','token_abuse','privilege_escalation','data_exfiltration','suspicious_api_usage')),
        severity VARCHAR(20) NOT NULL CHECK (severity IN ('low','medium','high','critical')),
        status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open','investigating','resolved','false_positive')),
        description TEXT NOT NULL,
        source_ip VARCHAR(45) NOT NULL,
        user_agent TEXT,
        indicators JSONB DEFAULT '{}',
        detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        resolved_at TIMESTAMPTZ,
        resolved_by UUID,
        resolution_note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_breach_events_org ON breach_events(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_breach_events_type ON breach_events(organization_id, event_type, severity)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS access_policies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        policy_name VARCHAR(100) NOT NULL,
        description TEXT,
        effect VARCHAR(10) NOT NULL CHECK (effect IN ('allow','deny')),
        conditions JSONB DEFAULT '{}',
        actions JSONB NOT NULL DEFAULT '[]',
        resources JSONB NOT NULL DEFAULT '[]',
        priority INTEGER NOT NULL DEFAULT 100,
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_access_policies_org ON access_policies(organization_id, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS access_policies`);
    await runner.query(`DROP TABLE IF EXISTS breach_events`);
    await runner.query(`DROP TABLE IF EXISTS session_devices`);
    await runner.query(`DROP TABLE IF EXISTS totp_devices`);
    await runner.query(`DROP TABLE IF EXISTS sso_providers`);
  }
}
