import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Contract Lifecycle Management (CLM): contracts, versions, amendments,
 * and alerts. Additive and reversible; PostgreSQL only, with SQLite parity
 * provided by TypeORM synchronisation in development.
 */
export class ContractManagement20261215020000 implements MigrationInterface {
  name = 'ContractManagement20261215020000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS clm_contracts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        contract_number VARCHAR(60) NOT NULL,
        title VARCHAR(240) NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        type VARCHAR(40) NOT NULL DEFAULT ''
          CHECK (type IN ('purchase_agreement','service_agreement','master_service_agreement','non_disclosure_agreement','level_agreement','framework_agreement','lease_agreement','maintenance_agreement','licensing_agreement','other')),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','under_review','pending_approval','active','expired','terminated','renewed','suspended')),
        parties JSONB NOT NULL DEFAULT '[]'::jsonb,
        total_value NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (total_value >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        effective_date TIMESTAMPTZ,
        expires_at TIMESTAMPTZ,
        milestones JSONB NOT NULL DEFAULT '[]'::jsonb,
        obligations JSONB NOT NULL DEFAULT '[]'::jsonb,
        terms JSONB NOT NULL DEFAULT '[]'::jsonb,
        renewal JSONB NOT NULL DEFAULT '{}'::jsonb,
        documents JSONB NOT NULL DEFAULT '[]'::jsonb,
        notes TEXT NOT NULL DEFAULT '',
        internal_notes TEXT NOT NULL DEFAULT '',
        owner_id UUID,
        approver_id UUID,
        approved_at TIMESTAMPTZ,
        signed_at TIMESTAMPTZ,
        terminated_at TIMESTAMPTZ,
        termination_reason TEXT NOT NULL DEFAULT '',
        is_auto_renew BOOLEAN NOT NULL DEFAULT false,
        renewal_notice_days INT NOT NULL DEFAULT 30,
        last_reviewed_at TIMESTAMPTZ,
        next_review_due_at TIMESTAMPTZ,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_clm_contract_number" ON clm_contracts (organization_id, contract_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_contract_org_status" ON clm_contracts (organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_contract_org_type" ON clm_contracts (organization_id, type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_contract_expiry" ON clm_contracts (organization_id, expires_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS clm_contract_versions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        contract_id UUID NOT NULL,
        version_number VARCHAR(20) NOT NULL,
        change_summary TEXT NOT NULL DEFAULT '',
        snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_contract_version_org_contract" ON clm_contract_versions (organization_id, contract_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS clm_contract_amendments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        contract_id UUID NOT NULL,
        amendment_number VARCHAR(60) NOT NULL,
        title TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'draft',
        value_change NUMERIC(16,2) NOT NULL DEFAULT 0,
        effective_date TIMESTAMPTZ,
        approved_by UUID,
        approved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_clm_contract_amendment_number" ON clm_contract_amendments (organization_id, amendment_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_contract_amendment_org_contract" ON clm_contract_amendments (organization_id, contract_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS clm_contract_alerts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        contract_id UUID NOT NULL,
        type VARCHAR(30) NOT NULL DEFAULT ''
          CHECK (type IN ('expiry','renewal','review','milestone','obligation','termination')),
        severity VARCHAR(20) NOT NULL DEFAULT ''
          CHECK (severity IN ('low','medium','high','critical')),
        title TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL DEFAULT '',
        due_at TIMESTAMPTZ,
        acknowledged BOOLEAN NOT NULL DEFAULT false,
        resolved BOOLEAN NOT NULL DEFAULT false,
        acknowledged_by UUID,
        acknowledged_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_contract_alert_org_contract" ON clm_contract_alerts (organization_id, contract_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_contract_alert_org_due" ON clm_contract_alerts (organization_id, due_at)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS clm_contract_alerts`);
    await runner.query(`DROP TABLE IF EXISTS clm_contract_amendments`);
    await runner.query(`DROP TABLE IF EXISTS clm_contract_versions`);
    await runner.query(`DROP TABLE IF EXISTS clm_contracts`);
  }
}
