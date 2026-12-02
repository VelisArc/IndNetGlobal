import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Generated from entity metadata by scripts/generate-migration.cjs.
 * Additive and reversible; PostgreSQL only (SQLite dev boots rely on synchronise).
 *   analytics_data_sources             DataSourceEntity
 *   analytics_metrics                  MetricEntity
 *   analytics_metric_values            MetricValueEntity
 *   analytics_alert_rules              AlertRuleEntity
 *   analytics_alerts                   AlertEntity
 *   analytics_dashboards               DashboardEntity
 *   analytics_dashboard_widgets        DashboardWidgetEntity
 *   analytics_dashboard_shares         DashboardShareEntity
 *   analytics_reports                  ReportEntity
 *   analytics_report_executions        ReportExecutionEntity
 *   analytics_queries                  QueryEntity
 *   analytics_data_lineage             DataLineageEntity
 *   analytics_anomalies                AnomalyEntity
 *   analytics_ml_models                MLModelEntity
 *   analytics_exports                  ExportEntity
 */
export class RealtimeAnalyticsEngine20261217000000 implements MigrationInterface {
  name = 'RealtimeAnalyticsEngine20261217000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_data_sources (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        type VARCHAR(13) NOT NULL,
        status VARCHAR(12) NOT NULL DEFAULT 'inactive',
        configuration JSONB NOT NULL,
        credentials JSONB,
        schema JSONB,
        sync_interval_minutes INTEGER NOT NULL DEFAULT 0,
        last_synced_at TIMESTAMPTZ,
        next_sync_at TIMESTAMPTZ,
        last_sync_result JSONB,
        sync_error_count INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by_id TEXT,
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_data_sources_organization_id_type" ON analytics_data_sources (organization_id, type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_data_sources_organization_id_status" ON analytics_data_sources (organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_metrics (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        data_source_id UUID,
        name TEXT NOT NULL,
        description TEXT,
        type VARCHAR(14) NOT NULL,
        unit TEXT NOT NULL,
        definition JSONB,
        query JSONB,
        dimensions JSONB,
        is_active BOOLEAN NOT NULL DEFAULT true,
        is_system BOOLEAN NOT NULL DEFAULT false,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_metrics_organization_id_name" ON analytics_metrics (organization_id, name)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_metrics_data_source_id_name" ON analytics_metrics (data_source_id, name)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_metrics_organization_id_type" ON analytics_metrics (organization_id, type)`);
    await runner.query(`ALTER TABLE analytics_metrics DROP CONSTRAINT IF EXISTS "FK_analytics_metrics_data_source_id"`);
    await runner.query(`ALTER TABLE analytics_metrics ADD CONSTRAINT "FK_analytics_metrics_data_source_id" FOREIGN KEY (data_source_id) REFERENCES analytics_data_sources(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_metric_values (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        metric_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        value NUMERIC(20,6) NOT NULL,
        dimensions JSONB,
        dimension_hash TEXT,
        timestamp TIMESTAMPTZ NOT NULL,
        granularity VARCHAR(11) NOT NULL DEFAULT 'minute',
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage')),
        CONSTRAINT CHK_analytics_metric_values_granularity CHECK (granularity IN ('second','minute','hour','day','week','month','quarter','year'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_metric_values_metric_id_timestamp" ON analytics_metric_values (metric_id, timestamp)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_metric_values_organization_id_timestamp" ON analytics_metric_values (organization_id, timestamp)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_metric_values_metric_id_dimension_hash" ON analytics_metric_values (metric_id, dimension_hash)`);
    await runner.query(`ALTER TABLE analytics_metric_values DROP CONSTRAINT IF EXISTS "FK_analytics_metric_values_metric_id"`);
    await runner.query(`ALTER TABLE analytics_metric_values ADD CONSTRAINT "FK_analytics_metric_values_metric_id" FOREIGN KEY (metric_id) REFERENCES analytics_metrics(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_alert_rules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        metric_id UUID NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        severity VARCHAR(13) NOT NULL,
        condition_type VARCHAR(18) NOT NULL,
        condition JSONB NOT NULL,
        evaluation_window_minutes INTEGER NOT NULL DEFAULT 1,
        trigger_threshold INTEGER NOT NULL DEFAULT 1,
        status VARCHAR(12) NOT NULL DEFAULT 'active',
        notification_channels JSONB,
        metadata JSONB,
        last_evaluated_at TIMESTAMPTZ,
        last_triggered_at TIMESTAMPTZ,
        trigger_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage')),
        CONSTRAINT CHK_analytics_metric_values_granularity CHECK (granularity IN ('second','minute','hour','day','week','month','quarter','year')),
        CONSTRAINT CHK_analytics_alert_rules_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alert_rules_condition_type CHECK (condition_type IN ('threshold','anomaly','rate_of_change','missing_data','custom')),
        CONSTRAINT CHK_analytics_alert_rules_status CHECK (status IN ('active','inactive','error'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_alert_rules_organization_id_status" ON analytics_alert_rules (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_alert_rules_metric_id_status" ON analytics_alert_rules (metric_id, status)`);
    await runner.query(`ALTER TABLE analytics_alert_rules DROP CONSTRAINT IF EXISTS "FK_analytics_alert_rules_metric_id"`);
    await runner.query(`ALTER TABLE analytics_alert_rules ADD CONSTRAINT "FK_analytics_alert_rules_metric_id" FOREIGN KEY (metric_id) REFERENCES analytics_metrics(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_alerts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        rule_id UUID NOT NULL,
        metric_id TEXT NOT NULL,
        severity VARCHAR(13) NOT NULL,
        status VARCHAR(16) NOT NULL DEFAULT 'active',
        title TEXT NOT NULL,
        message TEXT,
        current_value NUMERIC(20,6) NOT NULL,
        threshold_value NUMERIC(20,6),
        context JSONB,
        acknowledged_by_id TEXT,
        acknowledged_at TIMESTAMPTZ,
        resolved_by_id TEXT,
        resolved_at TIMESTAMPTZ,
        resolution_notes JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage')),
        CONSTRAINT CHK_analytics_metric_values_granularity CHECK (granularity IN ('second','minute','hour','day','week','month','quarter','year')),
        CONSTRAINT CHK_analytics_alert_rules_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alert_rules_condition_type CHECK (condition_type IN ('threshold','anomaly','rate_of_change','missing_data','custom')),
        CONSTRAINT CHK_analytics_alert_rules_status CHECK (status IN ('active','inactive','error')),
        CONSTRAINT CHK_analytics_alerts_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alerts_status CHECK (status IN ('active','acknowledged','resolved','suppressed'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_alerts_organization_id_status" ON analytics_alerts (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_alerts_rule_id_status" ON analytics_alerts (rule_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_alerts_metric_id_status" ON analytics_alerts (metric_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_alerts_organization_id_created_at" ON analytics_alerts (organization_id, created_at)`);
    await runner.query(`ALTER TABLE analytics_alerts DROP CONSTRAINT IF EXISTS "FK_analytics_alerts_rule_id"`);
    await runner.query(`ALTER TABLE analytics_alerts ADD CONSTRAINT "FK_analytics_alerts_rule_id" FOREIGN KEY (rule_id) REFERENCES analytics_alert_rules(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_dashboards (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        status VARCHAR(13) NOT NULL DEFAULT 'draft',
        layout JSONB NOT NULL,
        variables JSONB,
        filters JSONB,
        view_count INTEGER NOT NULL DEFAULT 0,
        last_viewed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by_id TEXT,
        updated_by_id TEXT,
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage')),
        CONSTRAINT CHK_analytics_metric_values_granularity CHECK (granularity IN ('second','minute','hour','day','week','month','quarter','year')),
        CONSTRAINT CHK_analytics_alert_rules_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alert_rules_condition_type CHECK (condition_type IN ('threshold','anomaly','rate_of_change','missing_data','custom')),
        CONSTRAINT CHK_analytics_alert_rules_status CHECK (status IN ('active','inactive','error')),
        CONSTRAINT CHK_analytics_alerts_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alerts_status CHECK (status IN ('active','acknowledged','resolved','suppressed')),
        CONSTRAINT CHK_analytics_dashboards_status CHECK (status IN ('draft','published','archived'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_dashboards_organization_id_status" ON analytics_dashboards (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_dashboards_organization_id_created_by_id" ON analytics_dashboards (organization_id, created_by_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_dashboard_widgets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        dashboard_id UUID NOT NULL,
        title TEXT NOT NULL,
        type VARCHAR(16) NOT NULL,
        configuration JSONB NOT NULL,
        query JSONB,
        visualization JSONB,
        order INTEGER NOT NULL DEFAULT 0,
        size JSONB,
        position JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage')),
        CONSTRAINT CHK_analytics_metric_values_granularity CHECK (granularity IN ('second','minute','hour','day','week','month','quarter','year')),
        CONSTRAINT CHK_analytics_alert_rules_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alert_rules_condition_type CHECK (condition_type IN ('threshold','anomaly','rate_of_change','missing_data','custom')),
        CONSTRAINT CHK_analytics_alert_rules_status CHECK (status IN ('active','inactive','error')),
        CONSTRAINT CHK_analytics_alerts_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alerts_status CHECK (status IN ('active','acknowledged','resolved','suppressed')),
        CONSTRAINT CHK_analytics_dashboards_status CHECK (status IN ('draft','published','archived')),
        CONSTRAINT CHK_analytics_dashboard_widgets_type CHECK (type IN ('line_chart','bar_chart','area_chart','pie_chart','donut_chart','gauge','kpi','table','heatmap','scatter_plot','funnel','sankey','treemap','geo_map','text','markdown','iframe'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_dashboard_widgets_dashboard_id_order" ON analytics_dashboard_widgets (dashboard_id, order)`);
    await runner.query(`ALTER TABLE analytics_dashboard_widgets DROP CONSTRAINT IF EXISTS "FK_analytics_dashboard_widgets_dashboard_id"`);
    await runner.query(`ALTER TABLE analytics_dashboard_widgets ADD CONSTRAINT "FK_analytics_dashboard_widgets_dashboard_id" FOREIGN KEY (dashboard_id) REFERENCES analytics_dashboards(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_dashboard_shares (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        dashboard_id UUID NOT NULL,
        shared_with_id TEXT NOT NULL,
        permission VARCHAR(9) NOT NULL DEFAULT 'view',
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage')),
        CONSTRAINT CHK_analytics_metric_values_granularity CHECK (granularity IN ('second','minute','hour','day','week','month','quarter','year')),
        CONSTRAINT CHK_analytics_alert_rules_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alert_rules_condition_type CHECK (condition_type IN ('threshold','anomaly','rate_of_change','missing_data','custom')),
        CONSTRAINT CHK_analytics_alert_rules_status CHECK (status IN ('active','inactive','error')),
        CONSTRAINT CHK_analytics_alerts_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alerts_status CHECK (status IN ('active','acknowledged','resolved','suppressed')),
        CONSTRAINT CHK_analytics_dashboards_status CHECK (status IN ('draft','published','archived')),
        CONSTRAINT CHK_analytics_dashboard_widgets_type CHECK (type IN ('line_chart','bar_chart','area_chart','pie_chart','donut_chart','gauge','kpi','table','heatmap','scatter_plot','funnel','sankey','treemap','geo_map','text','markdown','iframe')),
        CONSTRAINT CHK_analytics_dashboard_shares_permission CHECK (permission IN ('view','edit','admin'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_dashboard_shares_dashboard_id_shared_with_id" ON analytics_dashboard_shares (dashboard_id, shared_with_id)`);
    await runner.query(`ALTER TABLE analytics_dashboard_shares DROP CONSTRAINT IF EXISTS "FK_analytics_dashboard_shares_dashboard_id"`);
    await runner.query(`ALTER TABLE analytics_dashboard_shares ADD CONSTRAINT "FK_analytics_dashboard_shares_dashboard_id" FOREIGN KEY (dashboard_id) REFERENCES analytics_dashboards(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_reports (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        status VARCHAR(12) NOT NULL DEFAULT 'draft',
        definition JSONB NOT NULL,
        schedule TEXT,
        schedule_config JSONB,
        last_generated_at TIMESTAMPTZ,
        next_generation_at TIMESTAMPTZ,
        generation_count INTEGER NOT NULL DEFAULT 0,
        failure_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by_id TEXT,
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage')),
        CONSTRAINT CHK_analytics_metric_values_granularity CHECK (granularity IN ('second','minute','hour','day','week','month','quarter','year')),
        CONSTRAINT CHK_analytics_alert_rules_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alert_rules_condition_type CHECK (condition_type IN ('threshold','anomaly','rate_of_change','missing_data','custom')),
        CONSTRAINT CHK_analytics_alert_rules_status CHECK (status IN ('active','inactive','error')),
        CONSTRAINT CHK_analytics_alerts_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alerts_status CHECK (status IN ('active','acknowledged','resolved','suppressed')),
        CONSTRAINT CHK_analytics_dashboards_status CHECK (status IN ('draft','published','archived')),
        CONSTRAINT CHK_analytics_dashboard_widgets_type CHECK (type IN ('line_chart','bar_chart','area_chart','pie_chart','donut_chart','gauge','kpi','table','heatmap','scatter_plot','funnel','sankey','treemap','geo_map','text','markdown','iframe')),
        CONSTRAINT CHK_analytics_dashboard_shares_permission CHECK (permission IN ('view','edit','admin')),
        CONSTRAINT CHK_analytics_reports_status CHECK (status IN ('draft','active','paused','archived'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_reports_organization_id_status" ON analytics_reports (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_reports_organization_id_schedule" ON analytics_reports (organization_id, schedule)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_report_executions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        report_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        status VARCHAR(13) NOT NULL DEFAULT 'pending',
        parameters JSONB,
        result JSONB,
        error JSONB,
        execution_time_ms NUMERIC(10,4) NOT NULL DEFAULT 0,
        started_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage')),
        CONSTRAINT CHK_analytics_metric_values_granularity CHECK (granularity IN ('second','minute','hour','day','week','month','quarter','year')),
        CONSTRAINT CHK_analytics_alert_rules_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alert_rules_condition_type CHECK (condition_type IN ('threshold','anomaly','rate_of_change','missing_data','custom')),
        CONSTRAINT CHK_analytics_alert_rules_status CHECK (status IN ('active','inactive','error')),
        CONSTRAINT CHK_analytics_alerts_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alerts_status CHECK (status IN ('active','acknowledged','resolved','suppressed')),
        CONSTRAINT CHK_analytics_dashboards_status CHECK (status IN ('draft','published','archived')),
        CONSTRAINT CHK_analytics_dashboard_widgets_type CHECK (type IN ('line_chart','bar_chart','area_chart','pie_chart','donut_chart','gauge','kpi','table','heatmap','scatter_plot','funnel','sankey','treemap','geo_map','text','markdown','iframe')),
        CONSTRAINT CHK_analytics_dashboard_shares_permission CHECK (permission IN ('view','edit','admin')),
        CONSTRAINT CHK_analytics_reports_status CHECK (status IN ('draft','active','paused','archived')),
        CONSTRAINT CHK_analytics_report_executions_status CHECK (status IN ('pending','running','completed','failed','cancelled'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_report_executions_report_id_status" ON analytics_report_executions (report_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_report_executions_organization_id_created_at" ON analytics_report_executions (organization_id, created_at)`);
    await runner.query(`ALTER TABLE analytics_report_executions DROP CONSTRAINT IF EXISTS "FK_analytics_report_executions_report_id"`);
    await runner.query(`ALTER TABLE analytics_report_executions ADD CONSTRAINT "FK_analytics_report_executions_report_id" FOREIGN KEY (report_id) REFERENCES analytics_reports(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_queries (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        query TEXT NOT NULL,
        parameters JSONB,
        status VARCHAR(13) NOT NULL DEFAULT 'pending',
        result JSONB,
        error JSONB,
        execution_time_ms NUMERIC(10,4) NOT NULL DEFAULT 0,
        rows_returned INTEGER NOT NULL DEFAULT 0,
        bytes_processed INTEGER NOT NULL DEFAULT 0,
        started_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by_id TEXT,
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage')),
        CONSTRAINT CHK_analytics_metric_values_granularity CHECK (granularity IN ('second','minute','hour','day','week','month','quarter','year')),
        CONSTRAINT CHK_analytics_alert_rules_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alert_rules_condition_type CHECK (condition_type IN ('threshold','anomaly','rate_of_change','missing_data','custom')),
        CONSTRAINT CHK_analytics_alert_rules_status CHECK (status IN ('active','inactive','error')),
        CONSTRAINT CHK_analytics_alerts_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alerts_status CHECK (status IN ('active','acknowledged','resolved','suppressed')),
        CONSTRAINT CHK_analytics_dashboards_status CHECK (status IN ('draft','published','archived')),
        CONSTRAINT CHK_analytics_dashboard_widgets_type CHECK (type IN ('line_chart','bar_chart','area_chart','pie_chart','donut_chart','gauge','kpi','table','heatmap','scatter_plot','funnel','sankey','treemap','geo_map','text','markdown','iframe')),
        CONSTRAINT CHK_analytics_dashboard_shares_permission CHECK (permission IN ('view','edit','admin')),
        CONSTRAINT CHK_analytics_reports_status CHECK (status IN ('draft','active','paused','archived')),
        CONSTRAINT CHK_analytics_report_executions_status CHECK (status IN ('pending','running','completed','failed','cancelled')),
        CONSTRAINT CHK_analytics_queries_status CHECK (status IN ('pending','running','completed','failed','cancelled'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_queries_organization_id_created_at" ON analytics_queries (organization_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_queries_organization_id_status" ON analytics_queries (organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_data_lineage (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        source_entity_id TEXT NOT NULL,
        source_entity_type TEXT NOT NULL,
        target_entity_id TEXT NOT NULL,
        target_entity_type TEXT NOT NULL,
        type VARCHAR(15) NOT NULL,
        transformation JSONB,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage')),
        CONSTRAINT CHK_analytics_metric_values_granularity CHECK (granularity IN ('second','minute','hour','day','week','month','quarter','year')),
        CONSTRAINT CHK_analytics_alert_rules_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alert_rules_condition_type CHECK (condition_type IN ('threshold','anomaly','rate_of_change','missing_data','custom')),
        CONSTRAINT CHK_analytics_alert_rules_status CHECK (status IN ('active','inactive','error')),
        CONSTRAINT CHK_analytics_alerts_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alerts_status CHECK (status IN ('active','acknowledged','resolved','suppressed')),
        CONSTRAINT CHK_analytics_dashboards_status CHECK (status IN ('draft','published','archived')),
        CONSTRAINT CHK_analytics_dashboard_widgets_type CHECK (type IN ('line_chart','bar_chart','area_chart','pie_chart','donut_chart','gauge','kpi','table','heatmap','scatter_plot','funnel','sankey','treemap','geo_map','text','markdown','iframe')),
        CONSTRAINT CHK_analytics_dashboard_shares_permission CHECK (permission IN ('view','edit','admin')),
        CONSTRAINT CHK_analytics_reports_status CHECK (status IN ('draft','active','paused','archived')),
        CONSTRAINT CHK_analytics_report_executions_status CHECK (status IN ('pending','running','completed','failed','cancelled')),
        CONSTRAINT CHK_analytics_queries_status CHECK (status IN ('pending','running','completed','failed','cancelled')),
        CONSTRAINT CHK_analytics_data_lineage_type CHECK (type IN ('direct','transformed','aggregated','derived','copied'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_data_lineage_organization_id_source_entity_id" ON analytics_data_lineage (organization_id, source_entity_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_data_lineage_organization_id_target_entity_id" ON analytics_data_lineage (organization_id, target_entity_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_anomalies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        metric_id TEXT NOT NULL,
        detected_at TIMESTAMPTZ NOT NULL,
        expected_value NUMERIC(20,6) NOT NULL,
        actual_value NUMERIC(20,6) NOT NULL,
        deviation_score NUMERIC(10,4) NOT NULL,
        type VARCHAR(21) NOT NULL,
        context JSONB,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage')),
        CONSTRAINT CHK_analytics_metric_values_granularity CHECK (granularity IN ('second','minute','hour','day','week','month','quarter','year')),
        CONSTRAINT CHK_analytics_alert_rules_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alert_rules_condition_type CHECK (condition_type IN ('threshold','anomaly','rate_of_change','missing_data','custom')),
        CONSTRAINT CHK_analytics_alert_rules_status CHECK (status IN ('active','inactive','error')),
        CONSTRAINT CHK_analytics_alerts_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alerts_status CHECK (status IN ('active','acknowledged','resolved','suppressed')),
        CONSTRAINT CHK_analytics_dashboards_status CHECK (status IN ('draft','published','archived')),
        CONSTRAINT CHK_analytics_dashboard_widgets_type CHECK (type IN ('line_chart','bar_chart','area_chart','pie_chart','donut_chart','gauge','kpi','table','heatmap','scatter_plot','funnel','sankey','treemap','geo_map','text','markdown','iframe')),
        CONSTRAINT CHK_analytics_dashboard_shares_permission CHECK (permission IN ('view','edit','admin')),
        CONSTRAINT CHK_analytics_reports_status CHECK (status IN ('draft','active','paused','archived')),
        CONSTRAINT CHK_analytics_report_executions_status CHECK (status IN ('pending','running','completed','failed','cancelled')),
        CONSTRAINT CHK_analytics_queries_status CHECK (status IN ('pending','running','completed','failed','cancelled')),
        CONSTRAINT CHK_analytics_data_lineage_type CHECK (type IN ('direct','transformed','aggregated','derived','copied')),
        CONSTRAINT CHK_analytics_anomalies_type CHECK (type IN ('spike','drop','trend_change','seasonality_break','outlier','level_shift'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_anomalies_organization_id_detected_at" ON analytics_anomalies (organization_id, detected_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_anomalies_metric_id_detected_at" ON analytics_anomalies (metric_id, detected_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_ml_models (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        type VARCHAR(21) NOT NULL,
        status VARCHAR(12) NOT NULL DEFAULT 'draft',
        configuration JSONB,
        training_config JSONB,
        metrics JSONB,
        model_path TEXT,
        version TEXT,
        trained_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by_id TEXT,
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage')),
        CONSTRAINT CHK_analytics_metric_values_granularity CHECK (granularity IN ('second','minute','hour','day','week','month','quarter','year')),
        CONSTRAINT CHK_analytics_alert_rules_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alert_rules_condition_type CHECK (condition_type IN ('threshold','anomaly','rate_of_change','missing_data','custom')),
        CONSTRAINT CHK_analytics_alert_rules_status CHECK (status IN ('active','inactive','error')),
        CONSTRAINT CHK_analytics_alerts_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alerts_status CHECK (status IN ('active','acknowledged','resolved','suppressed')),
        CONSTRAINT CHK_analytics_dashboards_status CHECK (status IN ('draft','published','archived')),
        CONSTRAINT CHK_analytics_dashboard_widgets_type CHECK (type IN ('line_chart','bar_chart','area_chart','pie_chart','donut_chart','gauge','kpi','table','heatmap','scatter_plot','funnel','sankey','treemap','geo_map','text','markdown','iframe')),
        CONSTRAINT CHK_analytics_dashboard_shares_permission CHECK (permission IN ('view','edit','admin')),
        CONSTRAINT CHK_analytics_reports_status CHECK (status IN ('draft','active','paused','archived')),
        CONSTRAINT CHK_analytics_report_executions_status CHECK (status IN ('pending','running','completed','failed','cancelled')),
        CONSTRAINT CHK_analytics_queries_status CHECK (status IN ('pending','running','completed','failed','cancelled')),
        CONSTRAINT CHK_analytics_data_lineage_type CHECK (type IN ('direct','transformed','aggregated','derived','copied')),
        CONSTRAINT CHK_analytics_anomalies_type CHECK (type IN ('spike','drop','trend_change','seasonality_break','outlier','level_shift')),
        CONSTRAINT CHK_analytics_ml_models_type CHECK (type IN ('forecasting','anomaly_detection','classification','regression','clustering','recommendation','nlp','custom')),
        CONSTRAINT CHK_analytics_ml_models_status CHECK (status IN ('draft','training','trained','deployed','failed','archived'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_ml_models_organization_id_status" ON analytics_ml_models (organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS analytics_exports (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        format VARCHAR(11) NOT NULL,
        query JSONB NOT NULL,
        status VARCHAR(13) NOT NULL DEFAULT 'pending',
        result JSONB,
        error JSONB,
        file_url TEXT,
        expires_at TIMESTAMPTZ,
        execution_time_ms NUMERIC(10,4) NOT NULL DEFAULT 0,
        rows_exported INTEGER NOT NULL DEFAULT 0,
        file_size_bytes INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by_id TEXT,
        CONSTRAINT CHK_analytics_data_sources_type CHECK (type IN ('database','api','file','stream','event','manual','webhook','scheduled')),
        CONSTRAINT CHK_analytics_data_sources_status CHECK (status IN ('active','inactive','error','syncing')),
        CONSTRAINT CHK_analytics_metrics_type CHECK (type IN ('counter','gauge','histogram','summary','rate','percentage')),
        CONSTRAINT CHK_analytics_metric_values_granularity CHECK (granularity IN ('second','minute','hour','day','week','month','quarter','year')),
        CONSTRAINT CHK_analytics_alert_rules_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alert_rules_condition_type CHECK (condition_type IN ('threshold','anomaly','rate_of_change','missing_data','custom')),
        CONSTRAINT CHK_analytics_alert_rules_status CHECK (status IN ('active','inactive','error')),
        CONSTRAINT CHK_analytics_alerts_severity CHECK (severity IN ('info','warning','critical','emergency')),
        CONSTRAINT CHK_analytics_alerts_status CHECK (status IN ('active','acknowledged','resolved','suppressed')),
        CONSTRAINT CHK_analytics_dashboards_status CHECK (status IN ('draft','published','archived')),
        CONSTRAINT CHK_analytics_dashboard_widgets_type CHECK (type IN ('line_chart','bar_chart','area_chart','pie_chart','donut_chart','gauge','kpi','table','heatmap','scatter_plot','funnel','sankey','treemap','geo_map','text','markdown','iframe')),
        CONSTRAINT CHK_analytics_dashboard_shares_permission CHECK (permission IN ('view','edit','admin')),
        CONSTRAINT CHK_analytics_reports_status CHECK (status IN ('draft','active','paused','archived')),
        CONSTRAINT CHK_analytics_report_executions_status CHECK (status IN ('pending','running','completed','failed','cancelled')),
        CONSTRAINT CHK_analytics_queries_status CHECK (status IN ('pending','running','completed','failed','cancelled')),
        CONSTRAINT CHK_analytics_data_lineage_type CHECK (type IN ('direct','transformed','aggregated','derived','copied')),
        CONSTRAINT CHK_analytics_anomalies_type CHECK (type IN ('spike','drop','trend_change','seasonality_break','outlier','level_shift')),
        CONSTRAINT CHK_analytics_ml_models_type CHECK (type IN ('forecasting','anomaly_detection','classification','regression','clustering','recommendation','nlp','custom')),
        CONSTRAINT CHK_analytics_ml_models_status CHECK (status IN ('draft','training','trained','deployed','failed','archived')),
        CONSTRAINT CHK_analytics_exports_format CHECK (format IN ('csv','json','parquet','excel','pdf')),
        CONSTRAINT CHK_analytics_exports_status CHECK (status IN ('pending','running','completed','failed','expired'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_exports_organization_id_created_at" ON analytics_exports (organization_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_analytics_exports_organization_id_status" ON analytics_exports (organization_id, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS analytics_exports`);
    await runner.query(`DROP TABLE IF EXISTS analytics_ml_models`);
    await runner.query(`DROP TABLE IF EXISTS analytics_anomalies`);
    await runner.query(`DROP TABLE IF EXISTS analytics_data_lineage`);
    await runner.query(`DROP TABLE IF EXISTS analytics_queries`);
    await runner.query(`DROP TABLE IF EXISTS analytics_report_executions`);
    await runner.query(`DROP TABLE IF EXISTS analytics_reports`);
    await runner.query(`DROP TABLE IF EXISTS analytics_dashboard_shares`);
    await runner.query(`DROP TABLE IF EXISTS analytics_dashboard_widgets`);
    await runner.query(`DROP TABLE IF EXISTS analytics_dashboards`);
    await runner.query(`DROP TABLE IF EXISTS analytics_alerts`);
    await runner.query(`DROP TABLE IF EXISTS analytics_alert_rules`);
    await runner.query(`DROP TABLE IF EXISTS analytics_metric_values`);
    await runner.query(`DROP TABLE IF EXISTS analytics_metrics`);
    await runner.query(`DROP TABLE IF EXISTS analytics_data_sources`);
  }
}
