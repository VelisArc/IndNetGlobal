import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Advanced Analytics: dashboards, reports, KPI scorecards.
 */
export class AdvancedAnalytics20261201080000 implements MigrationInterface {
  name = 'AdvancedAnalytics20261201080000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS analytics_dashboards (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(200) NOT NULL,
      dashboard_type varchar(40) NOT NULL DEFAULT 'executive',
      widgets jsonb NOT NULL DEFAULT '[]'::jsonb,
      filters jsonb NOT NULL DEFAULT '{}'::jsonb,
      is_default boolean NOT NULL DEFAULT false,
      is_public boolean NOT NULL DEFAULT false,
      created_by uuid,
      updated_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_analytics_dashboard_org_type" ON analytics_dashboards (organization_id, dashboard_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_analytics_dashboard_org_default" ON analytics_dashboards (organization_id, is_default)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS analytics_dashboard_reports (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(200) NOT NULL,
      report_type varchar(100) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'draft',
      format varchar(20) NOT NULL DEFAULT 'pdf',
      parameters jsonb NOT NULL DEFAULT '{}'::jsonb,
      storage_path text,
      file_size_bytes bigint,
      generated_at timestamp,
      error_message text,
      is_scheduled boolean NOT NULL DEFAULT false,
      cron_expression varchar(50),
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_analytics_report_org_status" ON analytics_dashboard_reports (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_analytics_report_org_created" ON analytics_dashboard_reports (organization_id, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS analytics_kpi_scorecards (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      kpi_name varchar(100) NOT NULL,
      category varchar(100) NOT NULL,
      value numeric(14,4) NOT NULL DEFAULT 0,
      unit varchar(20) NOT NULL DEFAULT 'count',
      period varchar(40) NOT NULL,
      period_start date NOT NULL,
      period_end date NOT NULL,
      target_value numeric(14,4) NOT NULL DEFAULT 0,
      variance_pct numeric(5,2) NOT NULL DEFAULT 0,
      trend varchar(20),
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_analytics_kpi_org_name" ON analytics_kpi_scorecards (organization_id, kpi_name)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_analytics_kpi_org_period" ON analytics_kpi_scorecards (organization_id, period)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS analytics_kpi_scorecards');
    await runner.query('DROP TABLE IF EXISTS analytics_dashboard_reports');
    await runner.query('DROP TABLE IF EXISTS analytics_dashboards');
  }
}
