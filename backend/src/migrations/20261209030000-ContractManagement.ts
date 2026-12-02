import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Contract Lifecycle Management: contracts, clauses, parties, milestones,
 * obligations, renewals and amendments. Additive and reversible; PostgreSQL
 * only, with SQLite parity provided by TypeORM synchronisation in development.
 */
export class ContractManagement20261209030000 implements MigrationInterface {
  name = 'ContractManagement20261209030000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS clm_contracts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        contract_number VARCHAR(80) NOT NULL,
        title VARCHAR(200) NOT NULL,
        type VARCHAR(40),
        status VARCHAR(30) NOT NULL DEFAULT 'draft',
        party_name VARCHAR(160),
        party_type VARCHAR(60),
        effective_date TIMESTAMPTZ,
        expiry_date TIMESTAMPTZ,
        value NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (value >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        renewal_terms TEXT NOT NULL DEFAULT '',
        auto_renew BOOLEAN NOT NULL DEFAULT false,
        notice_period_days INT NOT NULL DEFAULT 1 CHECK (notice_period_days >= 0 AND notice_period_days <= 365),
        renewal_alert_days INT NOT NULL DEFAULT 14 CHECK (renewal_alert_days >= 0 AND renewal_alert_days <= 365),
        signed_document_url TEXT,
        signed_at TIMESTAMPTZ,
        signed_by VARCHAR(160),
        version INT NOT NULL DEFAULT 1 CHECK (version >= 1),
        parent_contract_id UUID,
        created_by VARCHAR(160),
        updated_by VARCHAR(160),
        terms_and_conditions TEXT NOT NULL DEFAULT '',
        internal_notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_clm_contract_parent FOREIGN KEY (parent_contract_id) REFERENCES clm_contracts(id) ON DELETE SET NULL
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_clm_contract_number" ON clm_contracts (organization_id, contract_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_contract_org_status" ON clm_contracts (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_contract_org_expiry" ON clm_contracts (organization_id, expiry_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_contract_org_created" ON clm_contracts (organization_id, created_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS clm_contract_clauses (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        contract_id UUID NOT NULL,
        clause_type VARCHAR(60) NOT NULL,
        clause_title VARCHAR(200) NOT NULL,
        clause_text TEXT NOT NULL,
        is_required BOOLEAN NOT NULL DEFAULT true,
        risk_level VARCHAR(20) NOT NULL DEFAULT 'medium',
        order_index INT NOT NULL DEFAULT 0 CHECK (order_index >= 0),
        fallback_position TEXT NOT NULL DEFAULT '',
        negotiation_notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_clm_clause_contract FOREIGN KEY (contract_id) REFERENCES clm_contracts(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_clause_contract" ON clm_contract_clauses (contract_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_clause_type" ON clm_contract_clauses (clause_type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS clm_contract_parties (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        contract_id UUID NOT NULL,
        party_name VARCHAR(160) NOT NULL,
        party_type VARCHAR(60) NOT NULL,
        role VARCHAR(60),
        contact_email VARCHAR(240),
        contact_phone VARCHAR(60),
        address TEXT NOT NULL DEFAULT '',
        signed BOOLEAN NOT NULL DEFAULT false,
        signed_at TIMESTAMPTZ,
        signature_url TEXT,
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_clm_party_contract FOREIGN KEY (contract_id) REFERENCES clm_contracts(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_party_contract" ON clm_contract_parties (contract_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_party_type" ON clm_contract_parties (party_type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS clm_contract_milestones (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        contract_id UUID NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        due_date TIMESTAMPTZ,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        completed_at TIMESTAMPTZ,
        owner VARCHAR(160),
        evidence_url TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_clm_milestone_contract FOREIGN KEY (contract_id) REFERENCES clm_contracts(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_milestone_contract" ON clm_contract_milestones (contract_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_milestone_status_due" ON clm_contract_milestones (status, due_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS clm_contract_obligations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        contract_id UUID NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        owner VARCHAR(160),
        due_date TIMESTAMPTZ,
        status VARCHAR(20) NOT NULL DEFAULT 'open',
        priority VARCHAR(20) NOT NULL DEFAULT 'medium',
        linked_milestone_id UUID,
        evidence_url TEXT NOT NULL DEFAULT '',
        remediation_notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_clm_obligation_contract FOREIGN KEY (contract_id) REFERENCES clm_contracts(id) ON DELETE CASCADE,
        CONSTRAINT FK_clm_obligation_milestone FOREIGN KEY (linked_milestone_id) REFERENCES clm_contract_milestones(id) ON DELETE SET NULL
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_obligation_contract" ON clm_contract_obligations (contract_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_obligation_status_due" ON clm_contract_obligations (status, due_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_obligation_owner" ON clm_contract_obligations (owner)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS clm_contract_renewals (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        contract_id UUID NOT NULL,
        renewal_date TIMESTAMPTZ NOT NULL,
        new_expiry_date TIMESTAMPTZ,
        new_value NUMERIC(14,2),
        new_currency VARCHAR(10),
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        decision VARCHAR(30),
        decision_by VARCHAR(160),
        decision_at TIMESTAMPTZ,
        notes TEXT NOT NULL DEFAULT '',
        renewed_contract_id TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_clm_renewal_contract FOREIGN KEY (contract_id) REFERENCES clm_contracts(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_renewal_contract" ON clm_contract_renewals (contract_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_renewal_date" ON clm_contract_renewals (renewal_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_renewal_status" ON clm_contract_renewals (status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS clm_contract_amendments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        contract_id UUID NOT NULL,
        amendment_number VARCHAR(60) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        effective_date TIMESTAMPTZ,
        status VARCHAR(30) NOT NULL DEFAULT 'draft',
        document_url TEXT,
        approved_by VARCHAR(160),
        approved_at TIMESTAMPTZ,
        change_summary TEXT NOT NULL DEFAULT '',
        rationale TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_clm_amendment_contract FOREIGN KEY (contract_id) REFERENCES clm_contracts(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_clm_amendment_number" ON clm_contract_amendments (contract_id, amendment_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_amendment_contract" ON clm_contract_amendments (contract_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_clm_amendment_status" ON clm_contract_amendments (status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS clm_contract_amendments');
    await runner.query('DROP TABLE IF EXISTS clm_contract_renewals');
    await runner.query('DROP TABLE IF EXISTS clm_contract_obligations');
    await runner.query('DROP TABLE IF EXISTS clm_contract_milestones');
    await runner.query('DROP TABLE IF EXISTS clm_contract_parties');
    await runner.query('DROP TABLE IF EXISTS clm_contract_clauses');
    await runner.query('DROP TABLE IF EXISTS clm_contracts');
  }
}
