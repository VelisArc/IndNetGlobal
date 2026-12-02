import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Generated from entity metadata by scripts/generate-migration.cjs.
 * Additive and reversible; PostgreSQL only (SQLite dev boots rely on synchronise).
 *   integrations                       IntegrationEntity
 *   integration_versions               IntegrationVersionEntity
 *   integration_installations          IntegrationInstallationEntity
 *   installation_logs                  InstallationLogEntity
 *   integration_reviews                IntegrationReviewEntity
 *   categories                         CategoryEntity
 *   collections                        CollectionEntity
 *   developer_profiles                 DeveloperProfileEntity
 *   marketplace_analytics              MarketplaceAnalyticsEntity
 *   webhook_events                     WebhookEventEntity
 */
export class IntegrationMarketplace20261217030000 implements MigrationInterface {
  name = 'IntegrationMarketplace20261217030000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS integrations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        publisher_id TEXT NOT NULL,
        category VARCHAR(50) NOT NULL,
        type VARCHAR(50) NOT NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'draft',
        name VARCHAR(200) NOT NULL,
        description TEXT,
        long_description TEXT,
        slug VARCHAR(200),
        version VARCHAR(20) NOT NULL DEFAULT '1.0.0',
        manifest JSONB,
        configuration JSONB,
        authentication_type VARCHAR(30) NOT NULL,
        authentication_config JSONB,
        oauth_config JSONB,
        permissions JSONB,
        webhooks JSONB,
        triggers JSONB,
        actions JSONB,
        data_mapping JSONB,
        pricing JSONB,
        is_free BOOLEAN NOT NULL DEFAULT false,
        price_monthly NUMERIC(12,2) NOT NULL DEFAULT 0,
        price_yearly NUMERIC(12,2) NOT NULL DEFAULT 0,
        trial_config JSONB,
        requirements JSONB,
        compatibility JSONB,
        documentation JSONB,
        logo JSONB,
        screenshots JSONB,
        video_url JSONB,
        install_count INTEGER NOT NULL DEFAULT 0,
        active_install_count INTEGER NOT NULL DEFAULT 0,
        rating NUMERIC(3,2) NOT NULL DEFAULT 0,
        review_count INTEGER NOT NULL DEFAULT 0,
        published_at TIMESTAMPTZ,
        approved_at TIMESTAMPTZ,
        rejected_at TIMESTAMPTZ,
        rejection_reason TEXT,
        suspended_at TIMESTAMPTZ,
        deleted_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_integrations_org_status" ON integrations (organizationId, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_integrations_org_category" ON integrations (organizationId, category)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_integrations_org_type" ON integrations (organizationId, type)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_integrations_org_slug" ON integrations (organizationId, slug)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_integrations_publisher" ON integrations (publisherId)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_integrations_status_published" ON integrations (status, publishedAt)`);
    await runner.query(`ALTER TABLE integrations DROP CONSTRAINT IF EXISTS "FK_integrations_publisherId"`);
    await runner.query(`ALTER TABLE integrations ADD CONSTRAINT "FK_integrations_publisherId" FOREIGN KEY (publisherId) REFERENCES developer_profiles(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS integration_versions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        integration_id TEXT NOT NULL,
        organization_id TEXT NOT NULL,
        version VARCHAR(20) NOT NULL,
        changelog TEXT,
        manifest JSONB,
        configuration JSONB,
        status VARCHAR(30) NOT NULL DEFAULT 'draft',
        published_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_integration_versions_integration" ON integration_versions (integrationId)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_integration_versions_org" ON integration_versions (organizationId)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_integration_versions_unique" ON integration_versions (integrationId, version)`);
    await runner.query(`ALTER TABLE integration_versions DROP CONSTRAINT IF EXISTS "FK_integration_versions_integrationId"`);
    await runner.query(`ALTER TABLE integration_versions ADD CONSTRAINT "FK_integration_versions_integrationId" FOREIGN KEY (integrationId) REFERENCES integrations(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS integration_installations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        integration_id TEXT NOT NULL,
        version_id TEXT NOT NULL,
        configuration JSONB,
        credentials JSONB,
        custom_config JSONB,
        installed_by_id TEXT,
        installed_at TIMESTAMPTZ,
        activated_at TIMESTAMPTZ,
        last_sync_at TIMESTAMPTZ,
        sync_error_count INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_integration_installations_installed_by" ON integration_installations (installedById)`);
    await runner.query(`ALTER TABLE integration_installations DROP CONSTRAINT IF EXISTS "FK_integration_installations_integrationId"`);
    await runner.query(`ALTER TABLE integration_installations ADD CONSTRAINT "FK_integration_installations_integrationId" FOREIGN KEY (integrationId) REFERENCES integrations(id) ON DELETE CASCADE`);
    await runner.query(`ALTER TABLE integration_installations DROP CONSTRAINT IF EXISTS "FK_integration_installations_versionId"`);
    await runner.query(`ALTER TABLE integration_installations ADD CONSTRAINT "FK_integration_installations_versionId" FOREIGN KEY (versionId) REFERENCES integration_versions(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS installation_logs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        installation_id TEXT NOT NULL,
        organization_id TEXT NOT NULL,
        level VARCHAR(20) NOT NULL DEFAULT 'info',
        message TEXT NOT NULL,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_installation_logs_installation" ON installation_logs (installationId)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_installation_logs_org" ON installation_logs (organizationId)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_installation_logs_level" ON installation_logs (level)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS integration_reviews (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        integration_id TEXT NOT NULL,
        organization_id TEXT NOT NULL,
        user_id TEXT,
        rating INTEGER NOT NULL,
        title VARCHAR(200),
        comment TEXT,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        moderated_by_id TEXT,
        moderated_at TIMESTAMPTZ,
        moderation_notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_integration_reviews_org" ON integration_reviews (organizationId)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_integration_reviews_unique" ON integration_reviews (integrationId, organizationId)`);
    await runner.query(`ALTER TABLE integration_reviews DROP CONSTRAINT IF EXISTS "FK_integration_reviews_integrationId"`);
    await runner.query(`ALTER TABLE integration_reviews ADD CONSTRAINT "FK_integration_reviews_integrationId" FOREIGN KEY (integrationId) REFERENCES integrations(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        name VARCHAR(100) NOT NULL,
        description TEXT,
        slug VARCHAR(100),
        parent_id TEXT,
        icon JSONB,
        order INTEGER NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_categories_org" ON categories (organizationId)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_categories_parent" ON categories (parentId)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_categories_slug" ON categories (slug)`);
    await runner.query(`ALTER TABLE categories DROP CONSTRAINT IF EXISTS "FK_categories_parentId"`);
    await runner.query(`ALTER TABLE categories ADD CONSTRAINT "FK_categories_parentId" FOREIGN KEY (parentId) REFERENCES categories(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS collections (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        slug VARCHAR(200),
        integration_ids JSONB,
        logo JSONB,
        is_public BOOLEAN NOT NULL DEFAULT false,
        is_featured BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_collections_org" ON collections (organizationId)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_collections_slug" ON collections (slug)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_collections_featured" ON collections (isFeatured)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS developer_profiles (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        display_name VARCHAR(200) NOT NULL,
        bio TEXT,
        logo JSONB,
        social_links JSONB,
        is_verified BOOLEAN NOT NULL DEFAULT false,
        total_installs INTEGER NOT NULL DEFAULT 0,
        average_rating NUMERIC(3,2) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_developer_profiles_org" ON developer_profiles (organizationId)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS marketplace_analytics (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        integration_id TEXT NOT NULL,
        organization_id TEXT NOT NULL,
        date DATE NOT NULL,
        views INTEGER NOT NULL DEFAULT 0,
        unique_views INTEGER NOT NULL DEFAULT 0,
        installs INTEGER NOT NULL DEFAULT 0,
        active_installs INTEGER NOT NULL DEFAULT 0,
        uninstalls INTEGER NOT NULL DEFAULT 0,
        revenue NUMERIC(12,2) NOT NULL DEFAULT 0,
        referrers JSONB,
        countries JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_marketplace_analytics_org_date" ON marketplace_analytics (organizationId, date)`);
    await runner.query(`ALTER TABLE marketplace_analytics DROP CONSTRAINT IF EXISTS "FK_marketplace_analytics_integrationId"`);
    await runner.query(`ALTER TABLE marketplace_analytics ADD CONSTRAINT "FK_marketplace_analytics_integrationId" FOREIGN KEY (integrationId) REFERENCES integrations(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS webhook_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        integration_id TEXT NOT NULL,
        organization_id TEXT NOT NULL,
        installation_id TEXT NOT NULL,
        event_type VARCHAR(100) NOT NULL,
        payload JSONB NOT NULL,
        headers JSONB,
        delivery_attempts INTEGER NOT NULL DEFAULT 0,
        delivered BOOLEAN NOT NULL DEFAULT false,
        delivered_at TIMESTAMPTZ,
        next_attempt_at TIMESTAMPTZ,
        last_error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_webhook_events_installation" ON webhook_events (installationId)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_webhook_events_org" ON webhook_events (organizationId)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_webhook_events_pending" ON webhook_events (delivered, nextAttemptAt)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_webhook_events_integration" ON webhook_events (integrationId)`);
    await runner.query(`ALTER TABLE webhook_events DROP CONSTRAINT IF EXISTS "FK_webhook_events_integrationId"`);
    await runner.query(`ALTER TABLE webhook_events ADD CONSTRAINT "FK_webhook_events_integrationId" FOREIGN KEY (integrationId) REFERENCES integrations(id) ON DELETE CASCADE`);
    await runner.query(`ALTER TABLE webhook_events DROP CONSTRAINT IF EXISTS "FK_webhook_events_installationId"`);
    await runner.query(`ALTER TABLE webhook_events ADD CONSTRAINT "FK_webhook_events_installationId" FOREIGN KEY (installationId) REFERENCES integration_installations(id) ON DELETE CASCADE`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS webhook_events`);
    await runner.query(`DROP TABLE IF EXISTS marketplace_analytics`);
    await runner.query(`DROP TABLE IF EXISTS developer_profiles`);
    await runner.query(`DROP TABLE IF EXISTS collections`);
    await runner.query(`DROP TABLE IF EXISTS categories`);
    await runner.query(`DROP TABLE IF EXISTS integration_reviews`);
    await runner.query(`DROP TABLE IF EXISTS installation_logs`);
    await runner.query(`DROP TABLE IF EXISTS integration_installations`);
    await runner.query(`DROP TABLE IF EXISTS integration_versions`);
    await runner.query(`DROP TABLE IF EXISTS integrations`);
  }
}
