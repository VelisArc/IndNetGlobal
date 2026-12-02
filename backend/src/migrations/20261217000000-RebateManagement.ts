import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Supplier rebate and chargeback management.
 *
 * Six additive tables: programme header, tier ladder, eligible transaction
 * ledger, period accruals, supplier claims and buyer-side chargebacks.
 * PostgreSQL only; local SQLite builds the schema through entity synchronise.
 */
export class RebateManagement20261217000000 implements MigrationInterface {
  name = 'RebateManagement20261217000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rebate_programs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        program_code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        supplier_id VARCHAR,
        supplier_name VARCHAR(240) NOT NULL DEFAULT '',
        program_type VARCHAR(30) NOT NULL DEFAULT 'volume'
          CHECK (program_type IN ('volume','growth','loyalty','prompt_payment','mixed')),
        calculation_basis VARCHAR(30) NOT NULL DEFAULT 'purchases'
          CHECK (calculation_basis IN ('purchases','receipts','invoices','payments','manual')),
        tier_mode VARCHAR(20) NOT NULL DEFAULT 'cumulative'
          CHECK (tier_mode IN ('marginal','cumulative','flat')),
        scope VARCHAR(20) NOT NULL DEFAULT 'all'
          CHECK (scope IN ('all','supplier','product','category')),
        product_ids TEXT NOT NULL DEFAULT '[]',
        categories TEXT NOT NULL DEFAULT '[]',
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        period_type VARCHAR(20) NOT NULL DEFAULT 'quarterly'
          CHECK (period_type IN ('monthly','quarterly','annual')),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        target_spend NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (target_spend >= 0),
        minimum_spend NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (minimum_spend >= 0),
        cap_amount NUMERIC(15,2),
        baseline_spend NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (baseline_spend >= 0),
        settlement_terms_days INTEGER NOT NULL DEFAULT 30
          CHECK (settlement_terms_days >= 0 AND settlement_terms_days <= 365),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','suspended','expired','terminated')),
        notes TEXT NOT NULL DEFAULT '',
        activated_at TIMESTAMP,
        terminated_at TIMESTAMP,
        created_by UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_rebate_program_dates CHECK (end_date >= start_date)
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_rebate_program_code ON rebate_programs(organization_id, program_code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_rebate_program_org_status ON rebate_programs(organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_rebate_program_org_supplier ON rebate_programs(organization_id, supplier_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rebate_tiers (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        program_id UUID NOT NULL REFERENCES rebate_programs(id) ON DELETE CASCADE,
        tier_order INTEGER NOT NULL,
        threshold_from NUMERIC(15,2) NOT NULL CHECK (threshold_from >= 0),
        threshold_to NUMERIC(15,2),
        rate_percent NUMERIC(7,4) NOT NULL DEFAULT 0
          CHECK (rate_percent >= 0 AND rate_percent <= 100),
        flat_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (flat_amount >= 0),
        description VARCHAR(200) NOT NULL DEFAULT '',
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_rebate_tier_window CHECK (threshold_to IS NULL OR threshold_to > threshold_from)
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_rebate_tier_order ON rebate_tiers(program_id, tier_order)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_rebate_tier_program ON rebate_tiers(program_id, threshold_from)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rebate_transactions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        program_id UUID NOT NULL REFERENCES rebate_programs(id) ON DELETE CASCADE,
        source_type VARCHAR(30) NOT NULL DEFAULT 'manual',
        source_id VARCHAR(120),
        source_reference VARCHAR(160) NOT NULL DEFAULT '',
        transaction_date DATE NOT NULL,
        base_amount NUMERIC(15,2) NOT NULL CHECK (base_amount > 0),
        quantity NUMERIC(15,3) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
        product_id VARCHAR,
        product_name VARCHAR(240) NOT NULL DEFAULT '',
        supplier_id VARCHAR,
        category VARCHAR(160) NOT NULL DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'eligible'
          CHECK (status IN ('eligible','excluded','reversed')),
        exclusion_reason TEXT NOT NULL DEFAULT '',
        metadata TEXT,
        created_by UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_rebate_transaction_source ON rebate_transactions(organization_id, program_id, source_type, source_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_rebate_transaction_org_program_date ON rebate_transactions(organization_id, program_id, transaction_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_rebate_transaction_org_status ON rebate_transactions(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rebate_accruals (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        program_id UUID NOT NULL REFERENCES rebate_programs(id) ON DELETE CASCADE,
        period_key VARCHAR(20) NOT NULL,
        period_start DATE NOT NULL,
        period_end DATE NOT NULL,
        eligible_spend NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (eligible_spend >= 0),
        transaction_count INTEGER NOT NULL DEFAULT 0 CHECK (transaction_count >= 0),
        tier_id UUID,
        tier_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
        tier_mode VARCHAR(20) NOT NULL DEFAULT 'cumulative',
        gross_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (gross_amount >= 0),
        adjustment_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        accrued_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        cap_applied BOOLEAN NOT NULL DEFAULT FALSE,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','posted','claimed','settled','reversed')),
        calculation TEXT,
        calculated_at TIMESTAMP,
        posted_at TIMESTAMP,
        claim_id UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_rebate_accrual_period CHECK (period_end >= period_start)
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_rebate_accrual_period ON rebate_accruals(organization_id, program_id, period_key)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_rebate_accrual_org_status ON rebate_accruals(organization_id, status, period_start)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_rebate_accrual_program ON rebate_accruals(program_id, period_start)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rebate_claims (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        claim_number VARCHAR(40) NOT NULL,
        program_id UUID NOT NULL REFERENCES rebate_programs(id) ON DELETE CASCADE,
        period_from DATE NOT NULL,
        period_to DATE NOT NULL,
        claimed_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (claimed_amount >= 0),
        approved_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (approved_amount >= 0),
        settled_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (settled_amount >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','submitted','under_review','approved','partially_approved','rejected','settled','cancelled')),
        submitted_by UUID,
        submitted_at TIMESTAMP,
        reviewed_by UUID,
        reviewed_at TIMESTAMP,
        reviewer_notes TEXT NOT NULL DEFAULT '',
        settlement_reference VARCHAR(160) NOT NULL DEFAULT '',
        settled_at TIMESTAMP,
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_rebate_claim_dates CHECK (period_to >= period_from)
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_rebate_claim_number ON rebate_claims(organization_id, claim_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_rebate_claim_org_status ON rebate_claims(organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_rebate_claim_program ON rebate_claims(program_id, period_from)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS rebate_chargebacks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR NOT NULL,
        chargeback_number VARCHAR(40) NOT NULL,
        supplier_id VARCHAR,
        supplier_name VARCHAR(240) NOT NULL DEFAULT '',
        source_type VARCHAR(30) NOT NULL DEFAULT 'manual'
          CHECK (source_type IN ('invoice','payment','receipt','manual')),
        source_reference VARCHAR(160) NOT NULL DEFAULT '',
        reason_code VARCHAR(40) NOT NULL
          CHECK (reason_code IN ('short_payment','price_variance','quality_deduction','freight_deduction','promotional_deduction','duplicate_invoice','unauthorized_charge','damage','late_delivery','other')),
        description TEXT NOT NULL DEFAULT '',
        amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
        recovered_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (recovered_amount >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        evidence_reference VARCHAR(500) NOT NULL DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','investigating','approved','rejected','partially_recovered','recovered','written_off')),
        assigned_to UUID,
        resolution_notes TEXT NOT NULL DEFAULT '',
        due_date DATE,
        resolved_at TIMESTAMP,
        created_by UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_chargeback_recovered CHECK (recovered_amount >= 0 AND recovered_amount <= amount)
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_chargeback_number ON rebate_chargebacks(organization_id, chargeback_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_chargeback_org_status ON rebate_chargebacks(organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_chargeback_org_supplier ON rebate_chargebacks(organization_id, supplier_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_chargeback_org_reason ON rebate_chargebacks(organization_id, reason_code)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS rebate_chargebacks`);
    await runner.query(`DROP TABLE IF EXISTS rebate_claims`);
    await runner.query(`DROP TABLE IF EXISTS rebate_accruals`);
    await runner.query(`DROP TABLE IF EXISTS rebate_transactions`);
    await runner.query(`DROP TABLE IF EXISTS rebate_tiers`);
    await runner.query(`DROP TABLE IF EXISTS rebate_programs`);
  }
}
