import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ethical Sourcing: versioned supplier codes of conduct, signed
 * acknowledgements, weighted assessments, non-conformance findings and audits.
 * Additive-only. Tenant isolation is enforced in the application layer, so no
 * blocking cross-tenant foreign keys are installed.
 */
export class EthicalSourcing20261211000000 implements MigrationInterface {
  name = 'EthicalSourcing20261211000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ethics_codes (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        version VARCHAR(20) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        status VARCHAR(24) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','published','superseded','retired')),
        clauses JSONB NOT NULL DEFAULT '[]'::jsonb,
        effective_from DATE,
        effective_to DATE,
        published_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ethics_codes_org_version" ON ethics_codes (organization_id, version)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ethics_codes_org_status" ON ethics_codes (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ethics_acknowledgements (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        supplier_id UUID NOT NULL,
        code_id UUID NOT NULL,
        signatory_name VARCHAR(120) NOT NULL,
        signatory_role VARCHAR(200),
        evidence_url TEXT,
        acknowledged_by UUID NOT NULL,
        acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ethics_ack_supplier_code" ON ethics_acknowledgements (organization_id, supplier_id, code_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ethics_ack_org_supplier" ON ethics_acknowledgements (organization_id, supplier_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ethics_assessments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        supplier_id UUID NOT NULL,
        title VARCHAR(200) NOT NULL,
        assessment_type VARCHAR(24) NOT NULL DEFAULT 'onboarding'
          CHECK (assessment_type IN ('onboarding','annual','audit','complaint','remediation')),
        status VARCHAR(24) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','in_review','final','rejected')),
        dimensions JSONB NOT NULL DEFAULT '[]'::jsonb,
        score NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 100),
        risk_band VARCHAR(16) NOT NULL DEFAULT 'low'
          CHECK (risk_band IN ('low','moderate','elevated','high','critical')),
        summary TEXT,
        assessed_by UUID NOT NULL,
        finalized_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ethics_assess_org_supplier" ON ethics_assessments (organization_id, supplier_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ethics_assess_org_status" ON ethics_assessments (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ethics_findings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        supplier_id UUID NOT NULL,
        assessment_id UUID,
        audit_id UUID,
        category VARCHAR(24) NOT NULL
          CHECK (category IN ('labor','health_safety','environment','anti_corruption','human_rights','data_privacy','traceability','other')),
        severity VARCHAR(16) NOT NULL
          CHECK (severity IN ('observation','minor','major','critical')),
        description VARCHAR(500) NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','root_cause','corrective_action','verified','closed','waived')),
        root_cause TEXT,
        corrective_action TEXT,
        due_date DATE,
        closed_at DATE,
        owner_user_id UUID,
        raised_by UUID NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ethics_findings_org_supplier" ON ethics_findings (organization_id, supplier_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ethics_findings_assessment" ON ethics_findings (assessment_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ethics_audits (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        supplier_id UUID NOT NULL,
        audit_type VARCHAR(24) NOT NULL CHECK (audit_type IN ('desk','onsite','third_party')),
        status VARCHAR(24) NOT NULL DEFAULT 'planned'
          CHECK (status IN ('planned','in_progress','completed','cancelled')),
        scheduled_at TIMESTAMPTZ NOT NULL,
        auditor_name VARCHAR(200),
        scope TEXT,
        conclusion TEXT,
        created_by UUID NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ethics_audits_org_supplier" ON ethics_audits (organization_id, supplier_id, scheduled_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS ethics_audits');
    await runner.query('DROP TABLE IF EXISTS ethics_findings');
    await runner.query('DROP TABLE IF EXISTS ethics_assessments');
    await runner.query('DROP TABLE IF EXISTS ethics_acknowledgements');
    await runner.query('DROP TABLE IF EXISTS ethics_codes');
  }
}
