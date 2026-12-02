import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Risk Management: risks, mitigations and incidents. Additive and reversible;
 * PostgreSQL only, with SQLite parity provided by TypeORM synchronisation in
 * development.
 */
export class RiskManagement20261209040000 implements MigrationInterface {
  name = 'RiskManagement20261209040000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rm_risks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        risk_number VARCHAR(60) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        category VARCHAR(30) NOT NULL DEFAULT 'operational',
        status VARCHAR(30) NOT NULL DEFAULT 'identified',
        severity VARCHAR(20) NOT NULL DEFAULT 'medium',
        likelihood VARCHAR(30) NOT NULL DEFAULT 'possible',
        risk_score INT NOT NULL DEFAULT 0 CHECK (risk_score >= 0 AND risk_score <= 25),
        owner VARCHAR(160),
        risk_owner_email VARCHAR(240),
        identified_date TIMESTAMPTZ,
        assessment_date TIMESTAMPTZ,
        target_resolution_date TIMESTAMPTZ,
        resolved_date TIMESTAMPTZ,
        impact_description TEXT NOT NULL DEFAULT '',
        mitigation_plan TEXT NOT NULL DEFAULT '',
        contingency_plan TEXT NOT NULL DEFAULT '',
        early_warning_indicators TEXT NOT NULL DEFAULT '',
        is_mitigated BOOLEAN NOT NULL DEFAULT false,
        residual_score INT NOT NULL DEFAULT 0 CHECK (residual_score >= 0 AND residual_score <= 25),
        created_by VARCHAR(160),
        updated_by VARCHAR(160),
        internal_notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_rm_risk_number" ON rm_risks (organization_id, risk_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rm_risk_org_status" ON rm_risks (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rm_risk_org_category" ON rm_risks (organization_id, category)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rm_risk_org_severity" ON rm_risks (organization_id, severity)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rm_risk_mitigations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        risk_id UUID NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        owner VARCHAR(160),
        due_date TIMESTAMPTZ,
        status VARCHAR(30) NOT NULL DEFAULT 'planned',
        progress_percent INT NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
        evidence_url TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_rm_mitigation_risk FOREIGN KEY (risk_id) REFERENCES rm_risks(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rm_mitigation_risk" ON rm_risk_mitigations (risk_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rm_mitigation_status" ON rm_risk_mitigations (status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rm_risk_incidents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        risk_id UUID NOT NULL,
        incident_number VARCHAR(60) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        severity VARCHAR(20) NOT NULL DEFAULT 'medium',
        status VARCHAR(30) NOT NULL DEFAULT 'reported',
        incident_date TIMESTAMPTZ NOT NULL,
        reported_date TIMESTAMPTZ,
        reported_by VARCHAR(160),
        impact TEXT NOT NULL DEFAULT '',
        root_cause TEXT NOT NULL DEFAULT '',
        corrective_action TEXT NOT NULL DEFAULT '',
        preventive_action TEXT NOT NULL DEFAULT '',
        resolved_date TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_rm_incident_risk FOREIGN KEY (risk_id) REFERENCES rm_risks(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_rm_incident_number" ON rm_risk_incidents (organization_id, incident_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rm_incident_risk" ON rm_risk_incidents (risk_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rm_incident_status" ON rm_risk_incidents (status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_rm_incident_severity" ON rm_risk_incidents (severity)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS rm_risk_incidents');
    await runner.query('DROP TABLE IF EXISTS rm_risk_mitigations');
    await runner.query('DROP TABLE IF EXISTS rm_risks');
  }
}
