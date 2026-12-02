import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdvancedModules20261202010000 implements MigrationInterface {
  name = 'AdvancedModules20261202010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ============================================
    // API Governance Tables
    // ============================================

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS api_definitions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        category VARCHAR(100) NOT NULL,
        tags TEXT[],
        status VARCHAR(50) DEFAULT 'draft',
        version INTEGER DEFAULT 1,
        metadata JSONB,
        openapi_spec JSONB,
        created_by UUID,
        updated_by UUID,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_api_definitions_org ON api_definitions(organization_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_api_definitions_status ON api_definitions(status)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_api_definitions_category ON api_definitions(category)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS api_versions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        api_id UUID NOT NULL,
        version_number INTEGER NOT NULL,
        status VARCHAR(50) DEFAULT 'draft',
        name VARCHAR(200) NOT NULL,
        description TEXT,
        openapi_spec JSONB,
        server_config JSONB,
        security_schemes JSONB,
        deprecation_info JSONB,
        deprecation_date TIMESTAMP,
        deprecation_notes TEXT,
        created_by UUID,
        updated_by UUID,
        retired_by UUID,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_api_versions_org ON api_versions(organization_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_api_versions_api_id ON api_versions(api_id)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS api_contracts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        api_id UUID NOT NULL,
        contract_type VARCHAR(100) NOT NULL,
        status VARCHAR(50) DEFAULT 'draft',
        effective_from DATE NOT NULL,
        effective_to DATE,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        terms JSONB,
        service_level_agreement JSONB,
        rate_limits JSONB,
        quotas JSONB,
        security_requirements JSONB,
        created_by UUID,
        updated_by UUID,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_api_contracts_org ON api_contracts(organization_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_api_contracts_api_id ON api_contracts(api_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_api_contracts_type ON api_contracts(contract_type)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS api_policies (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        type VARCHAR(50) NOT NULL,
        applied_to VARCHAR(50) DEFAULT 'global',
        rules JSONB NOT NULL,
        status VARCHAR(50) DEFAULT 'active',
        priority INTEGER DEFAULT 0,
        created_by UUID,
        updated_by UUID,
        last_applied_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_api_policies_org ON api_policies(organization_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_api_policies_type ON api_policies(type)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_api_policies_applied_to ON api_policies(applied_to)
    `);

    // ============================================
    // Developer Experience Tables
    // ============================================

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS developer_profiles (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        user_id UUID NOT NULL,
        bio TEXT,
        skills TEXT[],
        experience_level VARCHAR(50) DEFAULT 'intermediate',
        preferred_languages TEXT[],
        github_url VARCHAR(500),
        linkedin_url VARCHAR(500),
        settings JSONB,
        favorite_endpoints TEXT[],
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_developer_profiles_org_user ON developer_profiles(organization_id, user_id)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS developer_sdks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        language VARCHAR(50) NOT NULL,
        framework VARCHAR(50),
        version VARCHAR(50) NOT NULL,
        status VARCHAR(20) DEFAULT 'active',
        download_url VARCHAR(500) NOT NULL,
        size VARCHAR(20),
        sha256 VARCHAR(64),
        release_notes TEXT,
        published_at TIMESTAMP,
        checksums JSONB,
        dependencies JSONB,
        examples JSONB,
        created_by UUID,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_sdks_org ON developer_sdks(organization_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_sdks_language ON developer_sdks(language)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_sdks_version ON developer_sdks(version)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS developer_webhooks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        event VARCHAR(100) NOT NULL,
        url VARCHAR(500) NOT NULL,
        method VARCHAR(10) DEFAULT 'POST',
        active BOOLEAN DEFAULT true,
        headers JSONB,
        payload JSONB,
        auth JSONB,
        filters JSONB,
        retry_config JSONB,
        response_history JSONB,
        created_by UUID,
        last_triggered_by UUID,
        last_triggered_at TIMESTAMP,
        last_response_at TIMESTAMP,
        total_triggers INTEGER DEFAULT 0,
        successful_triggers INTEGER DEFAULT 0,
        failed_triggers INTEGER DEFAULT 0,
        timeout_ms INTEGER DEFAULT 5000,
        expires_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_webhooks_org ON developer_webhooks(organization_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_webhooks_event ON developer_webhooks(event)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_webhooks_url ON developer_webhooks(url)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_webhooks_status ON developer_webhooks(active)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS developer_integrations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        integration_key VARCHAR(100) NOT NULL,
        name VARCHAR(200) NOT NULL,
        category VARCHAR(100) NOT NULL,
        status VARCHAR(50) DEFAULT 'available',
        configuration JSONB,
        credentials JSONB,
        connection_details JSONB,
        connected_at TIMESTAMP,
        expires_at TIMESTAMP,
        webhook_url VARCHAR(500),
        error_message TEXT,
        last_health_check TIMESTAMP,
        sync_method VARCHAR(50) DEFAULT 'polling',
        sync_interval_seconds INTEGER DEFAULT 300,
        capabilities JSONB,
        features TEXT[],
        settings JSONB,
        created_by UUID,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_developer_integrations_org_key ON developer_integrations(organization_id, integration_key)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_integrations_org ON developer_integrations(organization_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_integrations_key ON developer_integrations(integration_key)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_integrations_status ON developer_integrations(status)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_integrations_category ON developer_integrations(category)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS developer_environments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        name VARCHAR(100) NOT NULL,
        status VARCHAR(20) DEFAULT 'active',
        url VARCHAR(500) NOT NULL,
        api_keys JSONB,
        webhooks JSONB,
        integrations JSONB,
        custom_headers JSONB,
        timeout_ms INTEGER DEFAULT 30000,
        rate_limits JSONB,
        features TEXT[],
        permissions JSONB,
        created_by UUID,
        updated_by UUID,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_developer_environments_org_name ON developer_environments(organization_id, name)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_environments_org ON developer_environments(organization_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_environments_status ON developer_environments(status)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_developer_environments_url ON developer_environments(url)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS developer_environments`);
    await queryRunner.query(`DROP TABLE IF EXISTS developer_integrations`);
    await queryRunner.query(`DROP TABLE IF EXISTS developer_webhooks`);
    await queryRunner.query(`DROP TABLE IF EXISTS developer_sdks`);
    await queryRunner.query(`DROP TABLE IF EXISTS developer_profiles`);
    await queryRunner.query(`DROP TABLE IF EXISTS api_policies`);
    await queryRunner.query(`DROP TABLE IF EXISTS api_contracts`);
    await queryRunner.query(`DROP TABLE IF EXISTS api_versions`);
    await queryRunner.query(`DROP TABLE IF EXISTS api_definitions`);
  }
}