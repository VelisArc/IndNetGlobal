import { MigrationInterface, QueryRunner } from 'typeorm';

/** Tenant-scoped report definitions, executions, dashboards and KPI history. */
export class AdvancedReporting20261201150000 implements MigrationInterface {
  name = 'AdvancedReporting20261201150000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS report_definitions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id uuid NOT NULL REFERENCES iam_organizations(id) ON DELETE CASCADE,
        code varchar(50) NOT NULL,
        name varchar(200) NOT NULL,
        description text,
        category varchar(50) NOT NULL,
        report_type varchar(30) NOT NULL,
        data_source text NOT NULL DEFAULT '{}',
        columns text NOT NULL DEFAULT '[]',
        visualizations text NOT NULL DEFAULT '[]',
        parameters text NOT NULL DEFAULT '[]',
        scheduling text NOT NULL DEFAULT '{}',
        permissions text NOT NULL DEFAULT '{}',
        cache text NOT NULL DEFAULT '{}',
        version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
        status varchar(30) NOT NULL DEFAULT 'draft',
        created_by uuid REFERENCES iam_users(id) ON DELETE SET NULL,
        last_updated_by uuid REFERENCES iam_users(id) ON DELETE SET NULL,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        published_at timestamp without time zone,
        CONSTRAINT uq_reporting_definition_org_code UNIQUE (organization_id, code),
        CONSTRAINT uq_reporting_definition_org_id UNIQUE (organization_id, id)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_definition_category ON report_definitions(organization_id, category)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_definition_status ON report_definitions(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS report_executions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id uuid NOT NULL REFERENCES iam_organizations(id) ON DELETE CASCADE,
        report_id uuid NOT NULL,
        parameters text NOT NULL DEFAULT '{}',
        status varchar(30) NOT NULL DEFAULT 'pending',
        result text NOT NULL DEFAULT '{}',
        exports text NOT NULL DEFAULT '[]',
        error text NOT NULL DEFAULT '{}',
        triggered_by varchar(50),
        executed_by uuid REFERENCES iam_users(id) ON DELETE SET NULL,
        executed_at timestamp without time zone NOT NULL DEFAULT NOW(),
        completed_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_reporting_execution_report FOREIGN KEY (organization_id, report_id)
          REFERENCES report_definitions(organization_id, id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_execution_report_time ON report_executions(organization_id, report_id, executed_at DESC)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_execution_actor_time ON report_executions(organization_id, executed_by, executed_at DESC)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_execution_status ON report_executions(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS dashboards (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id uuid NOT NULL REFERENCES iam_organizations(id) ON DELETE CASCADE,
        name varchar(200) NOT NULL,
        description text,
        category varchar(50) NOT NULL,
        layout text NOT NULL DEFAULT '{}',
        global_filters text NOT NULL DEFAULT '[]',
        theme text NOT NULL DEFAULT '{}',
        is_public boolean NOT NULL DEFAULT false,
        owner_id uuid NOT NULL REFERENCES iam_users(id) ON DELETE RESTRICT,
        sharing text NOT NULL DEFAULT '{}',
        view_count integer NOT NULL DEFAULT 0 CHECK (view_count >= 0),
        favorite_count integer NOT NULL DEFAULT 0 CHECK (favorite_count >= 0),
        status varchar(30) NOT NULL DEFAULT 'draft',
        created_by uuid REFERENCES iam_users(id) ON DELETE SET NULL,
        last_updated_by uuid REFERENCES iam_users(id) ON DELETE SET NULL,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        last_viewed_at timestamp without time zone,
        CONSTRAINT uq_reporting_dashboard_org_id UNIQUE (organization_id, id)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_dashboard_owner ON dashboards(organization_id, owner_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_dashboard_public ON dashboards(organization_id, is_public)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS kpi_definitions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id uuid NOT NULL REFERENCES iam_organizations(id) ON DELETE CASCADE,
        code varchar(50) NOT NULL,
        name varchar(200) NOT NULL,
        description text,
        category varchar(50) NOT NULL,
        kpi_type varchar(30) NOT NULL,
        formula text NOT NULL DEFAULT '{}',
        targets text NOT NULL DEFAULT '{}',
        visualization text NOT NULL DEFAULT '{}',
        calculation text NOT NULL DEFAULT '{}',
        alerts text NOT NULL DEFAULT '{}',
        is_active boolean NOT NULL DEFAULT true,
        owner_id uuid REFERENCES iam_users(id) ON DELETE SET NULL,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_reporting_kpi_org_code UNIQUE (organization_id, code),
        CONSTRAINT uq_reporting_kpi_org_id UNIQUE (organization_id, id)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_kpi_category ON kpi_definitions(organization_id, category)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_kpi_type ON kpi_definitions(organization_id, kpi_type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS kpi_values (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id uuid NOT NULL REFERENCES iam_organizations(id) ON DELETE CASCADE,
        kpi_id uuid NOT NULL,
        period varchar(20) NOT NULL,
        period_start date NOT NULL,
        period_end date NOT NULL,
        value numeric(14,4) NOT NULL,
        target_value numeric(14,4),
        variance_pct numeric(5,2),
        status varchar(20),
        dimension_values text NOT NULL DEFAULT '{}',
        metadata text NOT NULL DEFAULT '{}',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_reporting_kpi_value_definition FOREIGN KEY (organization_id, kpi_id)
          REFERENCES kpi_definitions(organization_id, id) ON DELETE CASCADE,
        CONSTRAINT uq_reporting_kpi_value_period UNIQUE (organization_id, kpi_id, period)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_kpi_value_org_period ON kpi_values(organization_id, period)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS scheduled_reports (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id uuid NOT NULL REFERENCES iam_organizations(id) ON DELETE CASCADE,
        report_id uuid NOT NULL,
        name varchar(200) NOT NULL,
        parameters text NOT NULL DEFAULT '{}',
        frequency varchar(30) NOT NULL,
        cron_expression varchar(100),
        timezone varchar(50) NOT NULL DEFAULT 'UTC',
        delivery text NOT NULL DEFAULT '{}',
        is_active boolean NOT NULL DEFAULT true,
        last_run timestamp without time zone,
        locked_until timestamp without time zone,
        next_run timestamp without time zone,
        run_count integer NOT NULL DEFAULT 0 CHECK (run_count >= 0),
        failure_count integer NOT NULL DEFAULT 0 CHECK (failure_count >= 0),
        last_failure timestamp without time zone,
        last_error text,
        created_by uuid REFERENCES iam_users(id) ON DELETE SET NULL,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_reporting_schedule_report FOREIGN KEY (organization_id, report_id)
          REFERENCES report_definitions(organization_id, id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_schedule_active ON scheduled_reports(organization_id, report_id, is_active)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_schedule_next ON scheduled_reports(organization_id, next_run)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS report_subscriptions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id uuid NOT NULL REFERENCES iam_organizations(id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES iam_users(id) ON DELETE CASCADE,
        report_id uuid,
        dashboard_id uuid,
        subscription_type varchar(20) NOT NULL,
        preferences text NOT NULL DEFAULT '{}',
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_reporting_subscription_report FOREIGN KEY (organization_id, report_id)
          REFERENCES report_definitions(organization_id, id) ON DELETE CASCADE,
        CONSTRAINT fk_reporting_subscription_dashboard FOREIGN KEY (organization_id, dashboard_id)
          REFERENCES dashboards(organization_id, id) ON DELETE CASCADE,
        CONSTRAINT ck_reporting_subscription_target CHECK ((report_id IS NOT NULL) <> (dashboard_id IS NOT NULL))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_subscription_user ON report_subscriptions(organization_id, user_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_reporting_subscription_report ON report_subscriptions(organization_id, report_id)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_reporting_subscription_report ON report_subscriptions(organization_id, user_id, subscription_type, report_id)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_reporting_subscription_dashboard ON report_subscriptions(organization_id, user_id, subscription_type, dashboard_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS report_subscriptions`);
    await runner.query(`DROP TABLE IF EXISTS scheduled_reports`);
    await runner.query(`DROP TABLE IF EXISTS kpi_values`);
    await runner.query(`DROP TABLE IF EXISTS kpi_definitions`);
    await runner.query(`DROP TABLE IF EXISTS dashboards`);
    await runner.query(`DROP TABLE IF EXISTS report_executions`);
    await runner.query(`DROP TABLE IF EXISTS report_definitions`);
  }
}
