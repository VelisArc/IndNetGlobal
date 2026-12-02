import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProcurementPolicy20261231060000 implements MigrationInterface {
  name = 'ProcurementPolicy20261231060000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS procurement_policies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        policy_type VARCHAR(40) NOT NULL DEFAULT 'spend_threshold'
          CHECK (policy_type IN ('spend_threshold','category_restriction','supplier_restriction','approval_required','delegation','escalation')),
        scope VARCHAR(40) NOT NULL DEFAULT 'global'
          CHECK (scope IN ('global','category','supplier','department','cost_center')),
        scope_ref VARCHAR(120),
        threshold_amount NUMERIC(14,2),
        currency VARCHAR(3) NOT NULL DEFAULT 'USD',
        condition TEXT,
        action VARCHAR(24) NOT NULL DEFAULT 'require_approval'
          CHECK (action IN ('allow','block','require_approval','escalate','warn')),
        severity VARCHAR(16) NOT NULL DEFAULT 'warning'
          CHECK (severity IN ('info','warning','critical')),
        status VARCHAR(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','suspended','archived')),
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pp_org ON procurement_policies(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pp_org_status ON procurement_policies(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pp_org_type ON procurement_policies(organization_id, policy_type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS approval_matrices (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        currency VARCHAR(3) NOT NULL DEFAULT 'USD',
        min_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        max_amount NUMERIC(14,2),
        approver_role VARCHAR(60),
        approver_user_id VARCHAR(100),
        sequence_order INTEGER NOT NULL DEFAULT 1,
        approval_type VARCHAR(16) NOT NULL DEFAULT 'sequential'
          CHECK (approval_type IN ('sequential','parallel','any_one')),
        escalation_hours INTEGER NOT NULL DEFAULT 48,
        status VARCHAR(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','suspended','archived')),
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_am_org ON approval_matrices(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_am_org_status ON approval_matrices(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS delegations_of_authority (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        delegator_id VARCHAR(100) NOT NULL,
        delegate_id VARCHAR(100) NOT NULL,
        max_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        currency VARCHAR(3) NOT NULL DEFAULT 'USD',
        scope VARCHAR(40) NOT NULL DEFAULT 'global',
        scope_ref VARCHAR(120),
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        status VARCHAR(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','expired','revoked')),
        reason TEXT,
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_doa_org ON delegations_of_authority(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_doa_org_status ON delegations_of_authority(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS policy_evaluations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        entity_type VARCHAR(60) NOT NULL,
        entity_id VARCHAR(120) NOT NULL,
        entity_ref VARCHAR(120),
        amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        currency VARCHAR(3) NOT NULL DEFAULT 'USD',
        result VARCHAR(24) NOT NULL DEFAULT 'allowed'
          CHECK (result IN ('allowed','blocked','approval_required','escalated','warned')),
        violations TEXT,
        required_approvals TEXT,
        evaluated_by VARCHAR(100),
        evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pe_org ON policy_evaluations(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pe_org_entity ON policy_evaluations(organization_id, entity_type, entity_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pe_org_result ON policy_evaluations(organization_id, result)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS policy_evaluations`);
    await runner.query(`DROP TABLE IF EXISTS delegations_of_authority`);
    await runner.query(`DROP TABLE IF EXISTS approval_matrices`);
    await runner.query(`DROP TABLE IF EXISTS procurement_policies`);
  }
}
