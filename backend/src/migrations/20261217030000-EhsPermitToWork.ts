import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EHS and Permit-to-Work.
 *
 * Five additive tables covering the hazard register, incident reporting and
 * investigation, corrective actions, scored inspections and permits to work.
 * PostgreSQL only; SQLite development builds the schema from the entities.
 */
export class EhsPermitToWork20261217030000 implements MigrationInterface {
  name = 'EhsPermitToWork20261217030000';

  private async isPostgres(runner: QueryRunner): Promise<boolean> {
    return runner.connection.options.type === 'postgres';
  }

  async up(runner: QueryRunner): Promise<void> {
    if (!(await this.isPostgres(runner))) return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ehs_hazards (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        hazard_code VARCHAR(40) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        category VARCHAR(30) NOT NULL DEFAULT 'physical'
          CHECK (category IN ('physical','chemical','biological','ergonomic','psychosocial','electrical','fire','mechanical','environmental','other')),
        location VARCHAR(200) NOT NULL DEFAULT '',
        process_area VARCHAR(200) NOT NULL DEFAULT '',
        likelihood INTEGER NOT NULL DEFAULT 3 CHECK (likelihood >= 1 AND likelihood <= 5),
        severity INTEGER NOT NULL DEFAULT 3 CHECK (severity >= 1 AND severity <= 5),
        risk_score INTEGER NOT NULL DEFAULT 9,
        risk_level VARCHAR(20) NOT NULL DEFAULT 'medium'
          CHECK (risk_level IN ('low','medium','high','critical')),
        controls TEXT NOT NULL DEFAULT '',
        ppe_required TEXT NOT NULL DEFAULT '[]',
        residual_likelihood INTEGER,
        residual_severity INTEGER,
        residual_score INTEGER,
        residual_level VARCHAR(20)
          CHECK (residual_level IS NULL OR residual_level IN ('low','medium','high','critical')),
        status VARCHAR(20) NOT NULL DEFAULT 'identified'
          CHECK (status IN ('identified','assessed','mitigating','controlled','monitored','closed')),
        owner_id UUID,
        identified_on DATE NOT NULL DEFAULT CURRENT_DATE,
        review_date DATE,
        next_review_date DATE,
        closed_at TIMESTAMP,
        created_by UUID,
        last_reviewed_at TIMESTAMP,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_ehs_hazard_code ON ehs_hazards(organization_id, hazard_code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_hazard_org_level ON ehs_hazards(organization_id, risk_level, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_hazard_org_review ON ehs_hazards(organization_id, next_review_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_hazard_org_location ON ehs_hazards(organization_id, location)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ehs_incidents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        incident_number VARCHAR(40) NOT NULL,
        incident_type VARCHAR(30) NOT NULL DEFAULT 'injury'
          CHECK (incident_type IN ('injury','near_miss','property_damage','environmental','fire','chemical_spill','vehicle','security','other')),
        severity VARCHAR(20) NOT NULL DEFAULT 'minor'
          CHECK (severity IN ('minor','moderate','major','critical','fatality')),
        occurred_at TIMESTAMP NOT NULL,
        reported_at TIMESTAMP NOT NULL DEFAULT NOW(),
        location VARCHAR(200) NOT NULL DEFAULT '',
        description TEXT NOT NULL,
        persons_affected INTEGER NOT NULL DEFAULT 0 CHECK (persons_affected >= 0),
        injuries INTEGER NOT NULL DEFAULT 0 CHECK (injuries >= 0),
        lost_time_days INTEGER NOT NULL DEFAULT 0 CHECK (lost_time_days >= 0),
        restricted_days INTEGER NOT NULL DEFAULT 0 CHECK (restricted_days >= 0),
        medical_treatment BOOLEAN NOT NULL DEFAULT FALSE,
        recordable BOOLEAN NOT NULL DEFAULT FALSE,
        reportable BOOLEAN NOT NULL DEFAULT FALSE,
        regulatory_body VARCHAR(160) NOT NULL DEFAULT '',
        regulatory_reference VARCHAR(120) NOT NULL DEFAULT '',
        regulatory_reported_at TIMESTAMP,
        investigation_status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (investigation_status IN ('pending','in_progress','completed')),
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','investigating','action_pending','closed')),
        immediate_actions TEXT NOT NULL DEFAULT '',
        root_cause TEXT NOT NULL DEFAULT '',
        investigation_notes TEXT NOT NULL DEFAULT '',
        witnesses TEXT NOT NULL DEFAULT '[]',
        hazard_id UUID,
        permit_id UUID,
        reported_by UUID,
        closed_by UUID,
        closed_at TIMESTAMP,
        created_by UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_ehs_incident_number ON ehs_incidents(organization_id, incident_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_incident_org_occurred ON ehs_incidents(organization_id, occurred_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_incident_org_status ON ehs_incidents(organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_incident_org_type ON ehs_incidents(organization_id, incident_type, severity)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ehs_corrective_actions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        action_number VARCHAR(40) NOT NULL,
        source_type VARCHAR(20) NOT NULL DEFAULT 'manual'
          CHECK (source_type IN ('incident','hazard','inspection','permit','audit','manual')),
        source_id UUID,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        priority VARCHAR(20) NOT NULL DEFAULT 'medium'
          CHECK (priority IN ('low','medium','high','critical')),
        assigned_to UUID,
        due_date DATE NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','in_progress','completed','verified','cancelled')),
        completed_at TIMESTAMP,
        completed_by UUID,
        completion_notes TEXT NOT NULL DEFAULT '',
        verified_by UUID,
        verified_at TIMESTAMP,
        effectiveness_notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_ehs_action_number ON ehs_corrective_actions(organization_id, action_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_action_org_status_due ON ehs_corrective_actions(organization_id, status, due_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_action_org_source ON ehs_corrective_actions(organization_id, source_type, source_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_action_org_assignee ON ehs_corrective_actions(organization_id, assigned_to)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ehs_inspections (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        inspection_number VARCHAR(40) NOT NULL,
        inspection_type VARCHAR(30) NOT NULL DEFAULT 'routine'
          CHECK (inspection_type IN ('routine','safety_walk','equipment','fire','environmental','permit_audit','regulatory')),
        area VARCHAR(200) NOT NULL DEFAULT '',
        inspector_id UUID,
        scheduled_date DATE NOT NULL,
        completed_date DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
          CHECK (status IN ('scheduled','in_progress','completed','closed','cancelled')),
        score NUMERIC(5,2)
          CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
        findings_count INTEGER NOT NULL DEFAULT 0 CHECK (findings_count >= 0),
        critical_findings INTEGER NOT NULL DEFAULT 0 CHECK (critical_findings >= 0),
        checklist TEXT NOT NULL DEFAULT '[]',
        summary TEXT NOT NULL DEFAULT '',
        next_inspection_date DATE,
        created_by UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_ehs_inspection_number ON ehs_inspections(organization_id, inspection_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_inspection_org_scheduled ON ehs_inspections(organization_id, scheduled_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_inspection_org_status ON ehs_inspections(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_inspection_org_area ON ehs_inspections(organization_id, area)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ehs_permits (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        permit_number VARCHAR(40) NOT NULL,
        permit_type VARCHAR(30) NOT NULL DEFAULT 'general'
          CHECK (permit_type IN ('hot_work','confined_space','work_at_height','electrical','excavation','chemical_handling','lockout_tagout','general')),
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        location VARCHAR(200) NOT NULL DEFAULT '',
        requested_by UUID,
        approved_by UUID,
        approved_at TIMESTAMP,
        valid_from TIMESTAMP NOT NULL,
        valid_to TIMESTAMP NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','requested','approved','active','suspended','closed','rejected','expired')),
        hazards TEXT NOT NULL DEFAULT '[]',
        precautions TEXT NOT NULL DEFAULT '[]',
        ppe_required TEXT NOT NULL DEFAULT '[]',
        workers TEXT NOT NULL DEFAULT '[]',
        contractor_name VARCHAR(200) NOT NULL DEFAULT '',
        isolation_required BOOLEAN NOT NULL DEFAULT FALSE,
        gas_test_required BOOLEAN NOT NULL DEFAULT FALSE,
        gas_test_result TEXT,
        rejection_reason TEXT NOT NULL DEFAULT '',
        suspension_reason TEXT NOT NULL DEFAULT '',
        closure_notes TEXT NOT NULL DEFAULT '',
        closed_by UUID,
        closed_at TIMESTAMP,
        activated_at TIMESTAMP,
        created_by UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_ehs_permit_window CHECK (valid_to > valid_from)
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_ehs_permit_number ON ehs_permits(organization_id, permit_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_permit_org_status ON ehs_permits(organization_id, status, valid_to)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_permit_org_location ON ehs_permits(organization_id, location)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_ehs_permit_org_window ON ehs_permits(organization_id, valid_from, valid_to)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (!(await this.isPostgres(runner))) return;
    await runner.query(`DROP TABLE IF EXISTS ehs_permits`);
    await runner.query(`DROP TABLE IF EXISTS ehs_inspections`);
    await runner.query(`DROP TABLE IF EXISTS ehs_corrective_actions`);
    await runner.query(`DROP TABLE IF EXISTS ehs_incidents`);
    await runner.query(`DROP TABLE IF EXISTS ehs_hazards`);
  }
}
