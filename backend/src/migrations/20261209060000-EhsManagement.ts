import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EHS (Environment, Health, Safety) Management: incidents, inspections,
 * findings and training. Additive and reversible; PostgreSQL only, with
 * SQLite parity provided by TypeORM synchronisation in development.
 */
export class EhsManagement20261209060000 implements MigrationInterface {
  name = 'EhsManagement20261209060000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ehs_incidents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        incident_number VARCHAR(60) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        incident_type VARCHAR(40) NOT NULL DEFAULT 'other',
        severity VARCHAR(20) NOT NULL DEFAULT 'minor',
        status VARCHAR(30) NOT NULL DEFAULT 'reported',
        incident_date TIMESTAMPTZ NOT NULL,
        reported_date TIMESTAMPTZ,
        reported_by VARCHAR(160),
        location VARCHAR(160),
        department TEXT NOT NULL DEFAULT '',
        injured_party TEXT NOT NULL DEFAULT '',
        nature_of_injury TEXT NOT NULL DEFAULT '',
        root_cause TEXT NOT NULL DEFAULT '',
        corrective_action TEXT NOT NULL DEFAULT '',
        preventive_action TEXT NOT NULL DEFAULT '',
        lost_work_days INT NOT NULL DEFAULT 0 CHECK (lost_work_days >= 0),
        restricted_work_days INT NOT NULL DEFAULT 0 CHECK (restricted_work_days >= 0),
        witness_statements TEXT NOT NULL DEFAULT '',
        photos_url TEXT,
        regulatory_report_required TEXT NOT NULL DEFAULT '',
        is_recordable BOOLEAN NOT NULL DEFAULT false,
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(160),
        updated_by VARCHAR(160),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ehs_incident_number" ON ehs_incidents (organization_id, incident_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ehs_incident_org_status" ON ehs_incidents (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ehs_incident_org_severity" ON ehs_incidents (organization_id, severity)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ehs_incident_org_date" ON ehs_incidents (organization_id, incident_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ehs_inspections (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        inspection_number VARCHAR(60) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        inspection_type VARCHAR(40) NOT NULL DEFAULT 'routine',
        status VARCHAR(30) NOT NULL DEFAULT 'scheduled',
        inspection_date TIMESTAMPTZ NOT NULL,
        completed_date TIMESTAMPTZ,
        inspector VARCHAR(160),
        location VARCHAR(160),
        department TEXT NOT NULL DEFAULT '',
        findings_count INT NOT NULL DEFAULT 0 CHECK (findings_count >= 0),
        critical_findings INT NOT NULL DEFAULT 0 CHECK (critical_findings >= 0),
        major_findings INT NOT NULL DEFAULT 0 CHECK (major_findings >= 0),
        minor_findings INT NOT NULL DEFAULT 0 CHECK (minor_findings >= 0),
        summary TEXT NOT NULL DEFAULT '',
        recommendations TEXT NOT NULL DEFAULT '',
        compliance_status TEXT NOT NULL DEFAULT 'pending',
        report_url TEXT,
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(160),
        updated_by VARCHAR(160),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ehs_inspection_number" ON ehs_inspections (organization_id, inspection_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ehs_inspection_org_status" ON ehs_inspections (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ehs_inspection_org_date" ON ehs_inspections (organization_id, inspection_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ehs_inspection_org_type" ON ehs_inspections (organization_id, inspection_type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ehs_findings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        inspection_id UUID NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        severity VARCHAR(20) NOT NULL DEFAULT 'medium',
        status VARCHAR(30) NOT NULL DEFAULT 'open',
        regulation_reference TEXT NOT NULL DEFAULT '',
        corrective_action TEXT NOT NULL DEFAULT '',
        due_date TIMESTAMPTZ,
        resolved_date TIMESTAMPTZ,
        assigned_to VARCHAR(160),
        evidence_url TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_ehs_finding_inspection FOREIGN KEY (inspection_id) REFERENCES ehs_inspections(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ehs_finding_inspection" ON ehs_findings (inspection_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ehs_finding_status" ON ehs_findings (status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ehs_finding_severity" ON ehs_findings (severity)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ehs_training (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        training_number VARCHAR(60) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        training_type VARCHAR(40) NOT NULL DEFAULT 'general_safety',
        status VARCHAR(30) NOT NULL DEFAULT 'scheduled',
        training_date TIMESTAMPTZ NOT NULL,
        expiry_date TIMESTAMPTZ,
        trainer VARCHAR(160),
        location TEXT NOT NULL DEFAULT '',
        attendee_count INT NOT NULL DEFAULT 0 CHECK (attendee_count >= 0),
        passed_count INT NOT NULL DEFAULT 0 CHECK (passed_count >= 0),
        curriculum TEXT NOT NULL DEFAULT '',
        materials_url TEXT NOT NULL DEFAULT '',
        certification_body TEXT NOT NULL DEFAULT '',
        is_mandatory BOOLEAN NOT NULL DEFAULT false,
        validity_period_days INT NOT NULL DEFAULT 365 CHECK (validity_period_days >= 0 AND validity_period_days <= 3650),
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(160),
        updated_by VARCHAR(160),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ehs_training_number" ON ehs_training (organization_id, training_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ehs_training_org_status" ON ehs_training (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ehs_training_org_type" ON ehs_training (organization_id, training_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ehs_training_org_expiry" ON ehs_training (organization_id, expiry_date)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS ehs_findings');
    await runner.query('DROP TABLE IF EXISTS ehs_training');
    await runner.query('DROP TABLE IF EXISTS ehs_inspections');
    await runner.query('DROP TABLE IF EXISTS ehs_incidents');
  }
}
