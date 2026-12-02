import { MigrationInterface, QueryRunner } from 'typeorm';

/** Business continuity processes, risks, plans, drills and incidents. Additive only. */
export class BusinessContinuityResilience20261210020000 implements MigrationInterface {
  name = 'BusinessContinuityResilience20261210020000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bc_processes (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        code VARCHAR(60) NOT NULL,
        name VARCHAR(200) NOT NULL,
        department VARCHAR(100) NOT NULL DEFAULT '',
        criticality VARCHAR(20) NOT NULL DEFAULT 'medium'
          CHECK (criticality IN ('critical','high','medium','low')),
        rto_hours NUMERIC(10,2) NOT NULL DEFAULT 24,
        rpo_hours NUMERIC(10,2) NOT NULL DEFAULT 24,
        impact_per_hour NUMERIC(14,2) NOT NULL DEFAULT 0,
        owner_name VARCHAR(200) NOT NULL DEFAULT '',
        dependencies JSONB,
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','under_review','retired')),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uix_bc_process_code ON bc_processes(organization_id, code)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bc_process_org_status ON bc_processes(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bc_risks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        category VARCHAR(30) NOT NULL DEFAULT 'operational'
          CHECK (category IN ('supplier','cyber','natural','operational','financial','regulatory','technology','geopolitical')),
        likelihood INTEGER NOT NULL DEFAULT 3 CHECK (likelihood BETWEEN 1 AND 5),
        impact INTEGER NOT NULL DEFAULT 3 CHECK (impact BETWEEN 1 AND 5),
        control_effectiveness INTEGER NOT NULL DEFAULT 50 CHECK (control_effectiveness BETWEEN 0 AND 100),
        inherent_score NUMERIC(8,2) NOT NULL DEFAULT 0,
        residual_score NUMERIC(8,2) NOT NULL DEFAULT 0,
        band VARCHAR(20) NOT NULL DEFAULT 'low',
        owner_name VARCHAR(200) NOT NULL DEFAULT '',
        mitigation_plan TEXT NOT NULL DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'identified'
          CHECK (status IN ('identified','assessed','mitigating','monitored','closed')),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bc_risk_org_status ON bc_risks(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bc_risk_org_category ON bc_risks(organization_id, category)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bc_plans (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        process_id UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        strategy VARCHAR(30) NOT NULL DEFAULT 'backup_restore'
          CHECK (strategy IN ('backup_restore','alternate_site','manual_workaround','dual_sourcing','cloud_failover','insurance')),
        summary TEXT NOT NULL DEFAULT '',
        steps JSONB,
        target_rto_hours NUMERIC(10,2) NOT NULL DEFAULT 24,
        target_rpo_hours NUMERIC(10,2) NOT NULL DEFAULT 24,
        owner_name VARCHAR(200) NOT NULL DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','approved','active','archived')),
        next_review_at DATE,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bc_plan_org_status ON bc_plans(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bc_plan_process ON bc_plans(organization_id, process_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bc_drills (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        plan_id UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        scheduled_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
          CHECK (status IN ('scheduled','in_progress','completed','failed')),
        actual_rto_hours NUMERIC(10,2),
        actual_rpo_hours NUMERIC(10,2),
        conformance_score NUMERIC(6,2) NOT NULL DEFAULT 0,
        findings JSONB,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bc_drill_org_status ON bc_drills(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bc_drill_plan ON bc_drills(organization_id, plan_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bc_incidents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        severity VARCHAR(10) NOT NULL DEFAULT 'sev3'
          CHECK (severity IN ('sev1','sev2','sev3','sev4')),
        process_id UUID,
        plan_id UUID,
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','contained','recovered','postmortem','closed')),
        started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        resolved_at TIMESTAMPTZ,
        impact_summary TEXT NOT NULL DEFAULT '',
        root_cause TEXT NOT NULL DEFAULT '',
        timeline JSONB,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bc_incident_org_status ON bc_incidents(organization_id, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS bc_incidents`);
    await runner.query(`DROP TABLE IF EXISTS bc_drills`);
    await runner.query(`DROP TABLE IF EXISTS bc_plans`);
    await runner.query(`DROP TABLE IF EXISTS bc_risks`);
    await runner.query(`DROP TABLE IF EXISTS bc_processes`);
  }
}
