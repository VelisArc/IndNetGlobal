import { MigrationInterface, QueryRunner } from 'typeorm';

export class ExecutiveCommandCenterSchema20270106000000 implements MigrationInterface {
  name = 'ExecutiveCommandCenterSchema20270106000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS executive_dashboards (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        dashboard_type varchar(40) NOT NULL,
        title varchar(200) NOT NULL,
        description text,
        slug varchar(200) UNIQUE,
        is_active boolean NOT NULL DEFAULT true,
        config jsonb NOT NULL DEFAULT '{}',
        widget_configuration jsonb NOT NULL DEFAULT '{}',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_executive_dashboards_org_type ON executive_dashboards (organization_id, dashboard_type)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_executive_dashboards_org_active ON executive_dashboards (organization_id, is_active)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_executive_dashboards_slug ON executive_dashboards (slug)`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS executive_dashboard_widgets (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        dashboard_id uuid NOT NULL,
        widget_type varchar(40) NOT NULL,
        name varchar(100) NOT NULL,
        title varchar(40) NOT NULL,
        source_module varchar(100),
        source_endpoint varchar(200),
        config jsonb NOT NULL DEFAULT '{}',
        display_order int NOT NULL DEFAULT 0,
        grid_size int NOT NULL DEFAULT 12,
        status varchar(20),
        value decimal(18,4),
        target_value decimal(18,4),
        unit varchar(10),
        variance_percent decimal(18,4),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_executive_widgets_dashboard ON executive_dashboard_widgets (dashboard_id)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_executive_widgets_org ON executive_dashboard_widgets (organization_id)`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS executive_kpis (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        name varchar(200) NOT NULL,
        kpi_type varchar(50) NOT NULL,
        category varchar(100),
        description text,
        unit varchar(40),
        data_type varchar(40),
        calculation_config jsonb NOT NULL DEFAULT '{}',
        source_module varchar(100),
        source_endpoint varchar(200),
        current_value decimal(18,4),
        previous_value decimal(18,4),
        target_value decimal(18,4),
        variance_percent decimal(8,2),
        status varchar(20),
        measured_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_executive_kpis_org_type ON executive_kpis (organization_id, kpi_type)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_executive_kpis_org_name ON executive_kpis (organization_id, name)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_executive_kpis_entity ON executive_kpis (entity_type, entity_id)`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS executive_alerts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        title varchar(200) NOT NULL,
        description text,
        urgency varchar(20) NOT NULL,
        category varchar(20) NOT NULL,
        status varchar(40) NOT NULL DEFAULT 'open',
        metadata jsonb NOT NULL DEFAULT '{}',
        source_module varchar(100),
        assigned_user_id varchar(100),
        due_at timestamptz,
        resolved_at timestamptz,
        resolution_notes text,
        escalation_level int NOT NULL DEFAULT 0,
        acknowledged boolean NOT NULL DEFAULT false,
        acknowledged_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_executive_alerts_org_urgency ON executive_alerts (organization_id, urgency)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_executive_alerts_org_status ON executive_alerts (organization_id, status)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_executive_alerts_org_category ON executive_alerts (organization_id, category)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_executive_alerts_created ON executive_alerts (created_at)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(`DROP TABLE IF EXISTS executive_alerts`);
    await queryRunner.query(`DROP TABLE IF EXISTS executive_kpis`);
    await queryRunner.query(`DROP TABLE IF EXISTS executive_dashboard_widgets`);
    await queryRunner.query(`DROP TABLE IF EXISTS executive_dashboards`);
  }
}