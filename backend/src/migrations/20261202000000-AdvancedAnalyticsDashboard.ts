import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdvancedAnalyticsDashboard20261202000000
  implements MigrationInterface
{
  name = 'AdvancedAnalyticsDashboard20261202000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Dashboard Templates
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS analytics_dashboard_templates (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        category VARCHAR(100) NOT NULL,
        configuration JSONB DEFAULT '{}',
        widget_templates JSONB DEFAULT '[]',
        data_source_templates JSONB DEFAULT '[]',
        version INTEGER DEFAULT 1,
        is_public BOOLEAN DEFAULT false,
        tags TEXT[],
        created_by UUID,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    // Dashboards
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS analytics_dashboards (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        template_id UUID,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        configuration JSONB DEFAULT '{}',
        layout JSONB DEFAULT '{"grid_size":12,"padding":16}',
        version INTEGER DEFAULT 1,
        is_favorite BOOLEAN DEFAULT false,
        tags TEXT[],
        created_by UUID,
        last_modified_by UUID,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    // Widgets
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS analytics_widgets (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        dashboard_id UUID NOT NULL,
        type VARCHAR(100) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        configuration JSONB DEFAULT '{}',
        position JSONB DEFAULT '{"x":0,"y":0,"w":4,"h":3}',
        data_source_id UUID,
        created_by UUID,
        refresh_interval INTEGER DEFAULT 0,
        is_active BOOLEAN DEFAULT true,
        query_params JSONB,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    // Data Sources
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS analytics_data_sources (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        type VARCHAR(50) NOT NULL,
        connection_config JSONB DEFAULT '{}',
        query_templates JSONB DEFAULT '[]',
        auth_method VARCHAR(50) DEFAULT 'service_account',
        credentials JSONB,
        is_active BOOLEAN DEFAULT true,
        created_by UUID,
        rate_limit JSONB DEFAULT '{"max_concurrent":5,"requests_per_minute":60}',
        retry_config JSONB DEFAULT '{"max_attempts":3,"backoff_ms":1000}',
        last_error TEXT,
        last_connected_at TIMESTAMP,
        connection_status VARCHAR(50) DEFAULT 'testing',
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    // Scheduled Reports
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS analytics_scheduled_reports (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        dashboard_id UUID,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        schedule_type VARCHAR(50) NOT NULL,
        schedule JSONB NOT NULL,
        format VARCHAR(50) DEFAULT 'pdf',
        include_data BOOLEAN DEFAULT true,
        recipients TEXT[],
        status VARCHAR(50) DEFAULT 'draft',
        timezone VARCHAR(50) DEFAULT 'UTC',
        last_run_at TIMESTAMP,
        next_run_at TIMESTAMP,
        run_count INTEGER DEFAULT 0,
        success_count INTEGER DEFAULT 0,
        failure_count INTEGER DEFAULT 0,
        created_by UUID,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    // Alerts
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS analytics_alerts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        severity VARCHAR(50) DEFAULT 'medium',
        category VARCHAR(100),
        source_type VARCHAR(100) NOT NULL,
        source_id VARCHAR(100) NOT NULL,
        condition JSONB,
        threshold DECIMAL(15,6),
        current_value DECIMAL(15,6),
        status VARCHAR(50) DEFAULT 'active',
        acknowledged_by UUID,
        acknowledged_at TIMESTAMP,
        resolved_by UUID,
        resolved_at TIMESTAMP,
        resolution_notes TEXT,
        created_by UUID,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    // Analytics Snapshots
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS analytics_snapshots (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        dashboard_id UUID,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        data_hash VARCHAR(64) NOT NULL,
        snapshot_data JSONB NOT NULL,
        metadata JSONB,
        expires_at TIMESTAMP,
        created_by UUID,
        size_bytes INTEGER DEFAULT 1,
        is_favorite BOOLEAN DEFAULT false,
        tags TEXT[],
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP
      )
    `);

    // Dashboard Shares
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS analytics_dashboard_shares (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        dashboard_id UUID NOT NULL,
        user_id UUID NOT NULL,
        shared_by UUID,
        permission VARCHAR(50) NOT NULL,
        is_active BOOLEAN DEFAULT true,
        expires_at TIMESTAMP,
        notes TEXT,
        created_at TIMESTAMP DEFAULT now(),
        updated_at TIMESTAMP DEFAULT now(),
        deleted_at TIMESTAMP,
        UNIQUE (dashboard_id, user_id, organization_id)
      )
    `);

    // Indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_analytics_dashboard_templates_org_active 
      ON analytics_dashboard_templates(organization_id, is_active)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_analytics_dashboards_org_favorite 
      ON analytics_dashboards(organization_id, is_favorite)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_analytics_widgets_dashboard 
      ON analytics_widgets(dashboard_id)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_analytics_data_sources_org 
      ON analytics_data_sources(organization_id)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_analytics_scheduled_reports_next_run 
      ON analytics_scheduled_reports(next_run_at)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_analytics_alerts_status_severity 
      ON analytics_alerts(status, severity)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_analytics_snapshots_dashboard 
      ON analytics_snapshots(dashboard_id)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS analytics_dashboard_shares`);
    await queryRunner.query(`DROP TABLE IF EXISTS analytics_snapshots`);
    await queryRunner.query(`DROP TABLE IF EXISTS analytics_alerts`);
    await queryRunner.query(`DROP TABLE IF EXISTS analytics_scheduled_reports`);
    await queryRunner.query(`DROP TABLE IF EXISTS analytics_data_sources`);
    await queryRunner.query(`DROP TABLE IF EXISTS analytics_widgets`);
    await queryRunner.query(`DROP TABLE IF EXISTS analytics_dashboards`);
    await queryRunner.query(`DROP TABLE IF EXISTS analytics_dashboard_templates`);
  }
}