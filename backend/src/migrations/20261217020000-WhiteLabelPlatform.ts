import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Generated from entity metadata by scripts/generate-migration.cjs.
 * Additive and reversible; PostgreSQL only (SQLite dev boots rely on synchronise).
 *   whitelabel_tenants                 TenantEntity
 *   whitelabel_tenant_users            TenantUserEntity
 *   whitelabel_themes                  TenantThemeEntity
 *   whitelabel_email_templates         TenantEmailTemplateEntity
 *   whitelabel_feature_flags           TenantFeatureFlagEntity
 *   whitelabel_tenant_analytics        TenantAnalyticsEntity
 *   whitelabel_custom_pages            CustomPageEntity
 *   whitelabel_webhooks                WebhookEntity
 *   whitelabel_webhook_deliveries      WebhookDeliveryEntity
 *   whitelabel_billing_plans           BillingPlanEntity
 *   whitelabel_tenant_subscriptions    TenantSubscriptionEntity
 */
export class WhiteLabelPlatform20261217020000 implements MigrationInterface {
  name = 'WhiteLabelPlatform20261217020000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS whitelabel_tenants (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        subdomain TEXT NOT NULL,
        custom_domain TEXT,
        custom_domain_status VARCHAR(13) DEFAULT 'pending',
        custom_domain_verified_at TIMESTAMPTZ,
        custom_domain_ssl_status TEXT,
        custom_domain_ssl_expires_at TIMESTAMPTZ,
        status VARCHAR(17) NOT NULL DEFAULT 'pending_setup',
        name TEXT NOT NULL,
        description TEXT,
        logo TEXT,
        favicon TEXT,
        theme JSONB,
        theme_mode VARCHAR(9) NOT NULL DEFAULT 'light',
        colors JSONB,
        fonts JSONB,
        custom_css JSONB,
        custom_js JSONB,
        email_templates_config JSONB,
        email_settings JSONB,
        smtp_config JSONB,
        dns_records JSONB,
        features JSONB,
        feature_flags_config JSONB,
        integrations JSONB,
        api_config JSONB,
        webhook_config JSONB,
        sso_config JSONB,
        oauth_config JSONB,
        metadata JSONB,
        trial_expires_at TIMESTAMPTZ,
        subscription_expires_at TIMESTAMPTZ,
        user_count INTEGER NOT NULL DEFAULT 0,
        active_user_count INTEGER NOT NULL DEFAULT 0,
        api_request_count INTEGER NOT NULL DEFAULT 0,
        storage_used_bytes INTEGER NOT NULL DEFAULT 0,
        last_activity_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_whitelabel_tenants_custom_domain_status CHECK (custom_domain_status IN ('pending','verifying','active','failed','expired')),
        CONSTRAINT CHK_whitelabel_tenants_status CHECK (status IN ('active','inactive','suspended','pending_setup','trial','expired')),
        CONSTRAINT CHK_whitelabel_tenants_theme_mode CHECK (theme_mode IN ('light','dark','auto'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_tenants_organization_id_status" ON whitelabel_tenants (organization_id, status)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_whitelabel_tenants_subdomain" ON whitelabel_tenants (subdomain)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_whitelabel_tenants_custom_domain" ON whitelabel_tenants (custom_domain)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS whitelabel_tenant_users (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        email TEXT NOT NULL,
        first_name TEXT,
        last_name TEXT,
        display_name TEXT,
        avatar TEXT,
        status VARCHAR(13) NOT NULL DEFAULT 'active',
        roles JSONB,
        permissions JSONB,
        preferences JSONB,
        last_login_at TIMESTAMPTZ,
        invited_at TIMESTAMPTZ,
        invited_by_id TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_whitelabel_tenants_custom_domain_status CHECK (custom_domain_status IN ('pending','verifying','active','failed','expired')),
        CONSTRAINT CHK_whitelabel_tenants_status CHECK (status IN ('active','inactive','suspended','pending_setup','trial','expired')),
        CONSTRAINT CHK_whitelabel_tenants_theme_mode CHECK (theme_mode IN ('light','dark','auto')),
        CONSTRAINT CHK_whitelabel_tenant_users_status CHECK (status IN ('active','inactive','invited','suspended','deleted'))
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_whitelabel_tenant_users_tenant_id_user_id" ON whitelabel_tenant_users (tenant_id, user_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_tenant_users_tenant_id_email" ON whitelabel_tenant_users (tenant_id, email)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_tenant_users_tenant_id_status" ON whitelabel_tenant_users (tenant_id, status)`);
    await runner.query(`ALTER TABLE whitelabel_tenant_users DROP CONSTRAINT IF EXISTS "FK_whitelabel_tenant_users_tenant_id"`);
    await runner.query(`ALTER TABLE whitelabel_tenant_users ADD CONSTRAINT "FK_whitelabel_tenant_users_tenant_id" FOREIGN KEY (tenant_id) REFERENCES whitelabel_tenants(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS whitelabel_themes (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        config JSONB NOT NULL,
        colors JSONB,
        fonts JSONB,
        components JSONB,
        is_default BOOLEAN NOT NULL DEFAULT false,
        is_system BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_whitelabel_tenants_custom_domain_status CHECK (custom_domain_status IN ('pending','verifying','active','failed','expired')),
        CONSTRAINT CHK_whitelabel_tenants_status CHECK (status IN ('active','inactive','suspended','pending_setup','trial','expired')),
        CONSTRAINT CHK_whitelabel_tenants_theme_mode CHECK (theme_mode IN ('light','dark','auto')),
        CONSTRAINT CHK_whitelabel_tenant_users_status CHECK (status IN ('active','inactive','invited','suspended','deleted'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_themes_tenant_id_name" ON whitelabel_themes (tenant_id, name)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_themes_tenant_id_is_default" ON whitelabel_themes (tenant_id, is_default)`);
    await runner.query(`ALTER TABLE whitelabel_themes DROP CONSTRAINT IF EXISTS "FK_whitelabel_themes_tenant_id"`);
    await runner.query(`ALTER TABLE whitelabel_themes ADD CONSTRAINT "FK_whitelabel_themes_tenant_id" FOREIGN KEY (tenant_id) REFERENCES whitelabel_tenants(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS whitelabel_email_templates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        type VARCHAR(22) NOT NULL,
        subject TEXT NOT NULL,
        html_content TEXT NOT NULL,
        text_content TEXT,
        variables JSONB,
        metadata JSONB,
        is_default BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_whitelabel_tenants_custom_domain_status CHECK (custom_domain_status IN ('pending','verifying','active','failed','expired')),
        CONSTRAINT CHK_whitelabel_tenants_status CHECK (status IN ('active','inactive','suspended','pending_setup','trial','expired')),
        CONSTRAINT CHK_whitelabel_tenants_theme_mode CHECK (theme_mode IN ('light','dark','auto')),
        CONSTRAINT CHK_whitelabel_tenant_users_status CHECK (status IN ('active','inactive','invited','suspended','deleted')),
        CONSTRAINT CHK_whitelabel_email_templates_type CHECK (type IN ('welcome','password_reset','email_verification','invitation','notification','security_alert','billing','custom'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_email_templates_tenant_id_type" ON whitelabel_email_templates (tenant_id, type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_email_templates_tenant_id_name" ON whitelabel_email_templates (tenant_id, name)`);
    await runner.query(`ALTER TABLE whitelabel_email_templates DROP CONSTRAINT IF EXISTS "FK_whitelabel_email_templates_tenant_id"`);
    await runner.query(`ALTER TABLE whitelabel_email_templates ADD CONSTRAINT "FK_whitelabel_email_templates_tenant_id" FOREIGN KEY (tenant_id) REFERENCES whitelabel_tenants(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS whitelabel_feature_flags (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        key TEXT NOT NULL,
        name TEXT,
        description TEXT,
        scope VARCHAR(10) NOT NULL DEFAULT 'tenant',
        enabled BOOLEAN NOT NULL DEFAULT false,
        targeting JSONB,
        variants JSONB,
        rollout_percentage INTEGER NOT NULL DEFAULT 0,
        created_by_id TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_whitelabel_tenants_custom_domain_status CHECK (custom_domain_status IN ('pending','verifying','active','failed','expired')),
        CONSTRAINT CHK_whitelabel_tenants_status CHECK (status IN ('active','inactive','suspended','pending_setup','trial','expired')),
        CONSTRAINT CHK_whitelabel_tenants_theme_mode CHECK (theme_mode IN ('light','dark','auto')),
        CONSTRAINT CHK_whitelabel_tenant_users_status CHECK (status IN ('active','inactive','invited','suspended','deleted')),
        CONSTRAINT CHK_whitelabel_email_templates_type CHECK (type IN ('welcome','password_reset','email_verification','invitation','notification','security_alert','billing','custom')),
        CONSTRAINT CHK_whitelabel_feature_flags_scope CHECK (scope IN ('global','tenant','user'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_feature_flags_tenant_id_key" ON whitelabel_feature_flags (tenant_id, key)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_feature_flags_tenant_id_enabled" ON whitelabel_feature_flags (tenant_id, enabled)`);
    await runner.query(`ALTER TABLE whitelabel_feature_flags DROP CONSTRAINT IF EXISTS "FK_whitelabel_feature_flags_tenant_id"`);
    await runner.query(`ALTER TABLE whitelabel_feature_flags ADD CONSTRAINT "FK_whitelabel_feature_flags_tenant_id" FOREIGN KEY (tenant_id) REFERENCES whitelabel_tenants(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS whitelabel_tenant_analytics (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        date DATE NOT NULL,
        page_views INTEGER NOT NULL DEFAULT 0,
        unique_visitors INTEGER NOT NULL DEFAULT 0,
        sessions INTEGER NOT NULL DEFAULT 0,
        avg_session_duration INTEGER NOT NULL DEFAULT 0,
        bounce_rate INTEGER NOT NULL DEFAULT 0,
        api_requests INTEGER NOT NULL DEFAULT 0,
        api_errors INTEGER NOT NULL DEFAULT 0,
        active_users INTEGER NOT NULL DEFAULT 0,
        new_users INTEGER NOT NULL DEFAULT 0,
        storage_used_bytes INTEGER NOT NULL DEFAULT 0,
        bandwidth_used_bytes INTEGER NOT NULL DEFAULT 0,
        top_pages JSONB,
        top_referrers JSONB,
        devices JSONB,
        browsers JSONB,
        countries JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_whitelabel_tenants_custom_domain_status CHECK (custom_domain_status IN ('pending','verifying','active','failed','expired')),
        CONSTRAINT CHK_whitelabel_tenants_status CHECK (status IN ('active','inactive','suspended','pending_setup','trial','expired')),
        CONSTRAINT CHK_whitelabel_tenants_theme_mode CHECK (theme_mode IN ('light','dark','auto')),
        CONSTRAINT CHK_whitelabel_tenant_users_status CHECK (status IN ('active','inactive','invited','suspended','deleted')),
        CONSTRAINT CHK_whitelabel_email_templates_type CHECK (type IN ('welcome','password_reset','email_verification','invitation','notification','security_alert','billing','custom')),
        CONSTRAINT CHK_whitelabel_feature_flags_scope CHECK (scope IN ('global','tenant','user'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_tenant_analytics_tenant_id_date" ON whitelabel_tenant_analytics (tenant_id, date)`);
    await runner.query(`ALTER TABLE whitelabel_tenant_analytics DROP CONSTRAINT IF EXISTS "FK_whitelabel_tenant_analytics_tenant_id"`);
    await runner.query(`ALTER TABLE whitelabel_tenant_analytics ADD CONSTRAINT "FK_whitelabel_tenant_analytics_tenant_id" FOREIGN KEY (tenant_id) REFERENCES whitelabel_tenants(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS whitelabel_custom_pages (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id TEXT NOT NULL,
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        slug TEXT NOT NULL,
        description TEXT,
        content JSONB NOT NULL,
        seo JSONB,
        is_published BOOLEAN NOT NULL DEFAULT false,
        published_at TIMESTAMPTZ,
        is_system BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_whitelabel_tenants_custom_domain_status CHECK (custom_domain_status IN ('pending','verifying','active','failed','expired')),
        CONSTRAINT CHK_whitelabel_tenants_status CHECK (status IN ('active','inactive','suspended','pending_setup','trial','expired')),
        CONSTRAINT CHK_whitelabel_tenants_theme_mode CHECK (theme_mode IN ('light','dark','auto')),
        CONSTRAINT CHK_whitelabel_tenant_users_status CHECK (status IN ('active','inactive','invited','suspended','deleted')),
        CONSTRAINT CHK_whitelabel_email_templates_type CHECK (type IN ('welcome','password_reset','email_verification','invitation','notification','security_alert','billing','custom')),
        CONSTRAINT CHK_whitelabel_feature_flags_scope CHECK (scope IN ('global','tenant','user'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_custom_pages_tenant_id_slug" ON whitelabel_custom_pages (tenant_id, slug)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_custom_pages_tenant_id_is_published" ON whitelabel_custom_pages (tenant_id, is_published)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS whitelabel_webhooks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id TEXT NOT NULL,
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        events JSONB NOT NULL,
        headers JSONB,
        is_active BOOLEAN NOT NULL DEFAULT true,
        retry_count INTEGER NOT NULL DEFAULT 0,
        max_retries INTEGER NOT NULL DEFAULT 3,
        secret TEXT,
        filter JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_whitelabel_tenants_custom_domain_status CHECK (custom_domain_status IN ('pending','verifying','active','failed','expired')),
        CONSTRAINT CHK_whitelabel_tenants_status CHECK (status IN ('active','inactive','suspended','pending_setup','trial','expired')),
        CONSTRAINT CHK_whitelabel_tenants_theme_mode CHECK (theme_mode IN ('light','dark','auto')),
        CONSTRAINT CHK_whitelabel_tenant_users_status CHECK (status IN ('active','inactive','invited','suspended','deleted')),
        CONSTRAINT CHK_whitelabel_email_templates_type CHECK (type IN ('welcome','password_reset','email_verification','invitation','notification','security_alert','billing','custom')),
        CONSTRAINT CHK_whitelabel_feature_flags_scope CHECK (scope IN ('global','tenant','user'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_webhooks_tenant_id_event" ON whitelabel_webhooks (tenant_id, event)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_webhooks_tenant_id_is_active" ON whitelabel_webhooks (tenant_id, is_active)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS whitelabel_webhook_deliveries (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        webhook_id UUID NOT NULL,
        tenant_id TEXT NOT NULL,
        organization_id TEXT NOT NULL,
        event TEXT NOT NULL,
        payload JSONB NOT NULL,
        status VARCHAR(13) NOT NULL DEFAULT 'pending',
        attempt INTEGER NOT NULL DEFAULT 0,
        response_status INTEGER,
        response_body TEXT,
        error TEXT,
        delivered_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        next_retry_at TIMESTAMPTZ,
        CONSTRAINT CHK_whitelabel_tenants_custom_domain_status CHECK (custom_domain_status IN ('pending','verifying','active','failed','expired')),
        CONSTRAINT CHK_whitelabel_tenants_status CHECK (status IN ('active','inactive','suspended','pending_setup','trial','expired')),
        CONSTRAINT CHK_whitelabel_tenants_theme_mode CHECK (theme_mode IN ('light','dark','auto')),
        CONSTRAINT CHK_whitelabel_tenant_users_status CHECK (status IN ('active','inactive','invited','suspended','deleted')),
        CONSTRAINT CHK_whitelabel_email_templates_type CHECK (type IN ('welcome','password_reset','email_verification','invitation','notification','security_alert','billing','custom')),
        CONSTRAINT CHK_whitelabel_feature_flags_scope CHECK (scope IN ('global','tenant','user')),
        CONSTRAINT CHK_whitelabel_webhook_deliveries_status CHECK (status IN ('pending','delivered','failed','retrying'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_webhook_deliveries_webhook_id_created_at" ON whitelabel_webhook_deliveries (webhook_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_webhook_deliveries_tenant_id_status" ON whitelabel_webhook_deliveries (tenant_id, status)`);
    await runner.query(`ALTER TABLE whitelabel_webhook_deliveries DROP CONSTRAINT IF EXISTS "FK_whitelabel_webhook_deliveries_webhook_id"`);
    await runner.query(`ALTER TABLE whitelabel_webhook_deliveries ADD CONSTRAINT "FK_whitelabel_webhook_deliveries_webhook_id" FOREIGN KEY (webhook_id) REFERENCES whitelabel_webhooks(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS whitelabel_billing_plans (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        price_monthly NUMERIC(10,2) NOT NULL,
        price_yearly NUMERIC(10,2) NOT NULL,
        features JSONB,
        limits JSONB,
        is_active BOOLEAN NOT NULL DEFAULT true,
        is_popular BOOLEAN NOT NULL DEFAULT false,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_whitelabel_tenants_custom_domain_status CHECK (custom_domain_status IN ('pending','verifying','active','failed','expired')),
        CONSTRAINT CHK_whitelabel_tenants_status CHECK (status IN ('active','inactive','suspended','pending_setup','trial','expired')),
        CONSTRAINT CHK_whitelabel_tenants_theme_mode CHECK (theme_mode IN ('light','dark','auto')),
        CONSTRAINT CHK_whitelabel_tenant_users_status CHECK (status IN ('active','inactive','invited','suspended','deleted')),
        CONSTRAINT CHK_whitelabel_email_templates_type CHECK (type IN ('welcome','password_reset','email_verification','invitation','notification','security_alert','billing','custom')),
        CONSTRAINT CHK_whitelabel_feature_flags_scope CHECK (scope IN ('global','tenant','user')),
        CONSTRAINT CHK_whitelabel_webhook_deliveries_status CHECK (status IN ('pending','delivered','failed','retrying'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_billing_plans_organization_id_is_active" ON whitelabel_billing_plans (organization_id, is_active)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS whitelabel_tenant_subscriptions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id TEXT NOT NULL,
        organization_id TEXT NOT NULL,
        plan_id TEXT NOT NULL,
        status VARCHAR(13) NOT NULL DEFAULT 'active',
        billing_interval VARCHAR(11) NOT NULL DEFAULT 'monthly',
        amount NUMERIC(10,2) NOT NULL,
        trial_ends_at TIMESTAMPTZ,
        current_period_start TIMESTAMPTZ,
        current_period_end TIMESTAMPTZ,
        cancelled_at TIMESTAMPTZ,
        ended_at TIMESTAMPTZ,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_whitelabel_tenants_custom_domain_status CHECK (custom_domain_status IN ('pending','verifying','active','failed','expired')),
        CONSTRAINT CHK_whitelabel_tenants_status CHECK (status IN ('active','inactive','suspended','pending_setup','trial','expired')),
        CONSTRAINT CHK_whitelabel_tenants_theme_mode CHECK (theme_mode IN ('light','dark','auto')),
        CONSTRAINT CHK_whitelabel_tenant_users_status CHECK (status IN ('active','inactive','invited','suspended','deleted')),
        CONSTRAINT CHK_whitelabel_email_templates_type CHECK (type IN ('welcome','password_reset','email_verification','invitation','notification','security_alert','billing','custom')),
        CONSTRAINT CHK_whitelabel_feature_flags_scope CHECK (scope IN ('global','tenant','user')),
        CONSTRAINT CHK_whitelabel_webhook_deliveries_status CHECK (status IN ('pending','delivered','failed','retrying')),
        CONSTRAINT CHK_whitelabel_tenant_subscriptions_status CHECK (status IN ('active','trialing','past_due','cancelled','ended','paused')),
        CONSTRAINT CHK_whitelabel_tenant_subscriptions_billing_interval CHECK (billing_interval IN ('monthly','yearly'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_tenant_subscriptions_tenant_id_status" ON whitelabel_tenant_subscriptions (tenant_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_whitelabel_tenant_subscriptions_tenant_id_plan_id" ON whitelabel_tenant_subscriptions (tenant_id, plan_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS whitelabel_tenant_subscriptions`);
    await runner.query(`DROP TABLE IF EXISTS whitelabel_billing_plans`);
    await runner.query(`DROP TABLE IF EXISTS whitelabel_webhook_deliveries`);
    await runner.query(`DROP TABLE IF EXISTS whitelabel_webhooks`);
    await runner.query(`DROP TABLE IF EXISTS whitelabel_custom_pages`);
    await runner.query(`DROP TABLE IF EXISTS whitelabel_tenant_analytics`);
    await runner.query(`DROP TABLE IF EXISTS whitelabel_feature_flags`);
    await runner.query(`DROP TABLE IF EXISTS whitelabel_email_templates`);
    await runner.query(`DROP TABLE IF EXISTS whitelabel_themes`);
    await runner.query(`DROP TABLE IF EXISTS whitelabel_tenant_users`);
    await runner.query(`DROP TABLE IF EXISTS whitelabel_tenants`);
  }
}
