import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Transfer Pricing & Tax Provision.
 *
 * Tables:
 *   tp_policies              - governed intercompany pricing policies
 *   tp_studies               - period arm's-length studies with an IQR range
 *   tp_tax_provisions        - current/deferred tax provision per period
 *   tp_reconciliation_items  - tax-rate reconciliation lines per provision
 */
export class TransferPricingTaxProvision20261221010000 implements MigrationInterface {
  name = 'TransferPricingTaxProvision20261221010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tp_policies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        method VARCHAR(20) NOT NULL DEFAULT 'tnmm'
          CHECK (method IN ('cup','cost_plus','resale_price','tnmm','profit_split')),
        entity_from VARCHAR(200) NOT NULL,
        entity_to VARCHAR(200) NOT NULL,
        product VARCHAR(200) NOT NULL DEFAULT '',
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tp_policy_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_policy_org ON tp_policies(organization_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tp_studies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        policy_id UUID NOT NULL REFERENCES tp_policies(id) ON DELETE CASCADE,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        tested_value NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (tested_value >= 0),
        arm_low NUMERIC(18,2) NOT NULL DEFAULT 0,
        arm_median NUMERIC(18,2) NOT NULL DEFAULT 0,
        arm_high NUMERIC(18,2) NOT NULL DEFAULT 0,
        adjustment NUMERIC(18,2) NOT NULL DEFAULT 0,
        within_range BOOLEAN NOT NULL DEFAULT TRUE,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','finalized')),
        finalized_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_study_org ON tp_studies(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_study_policy ON tp_studies(organization_id, policy_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_study_period ON tp_studies(organization_id, period)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tp_tax_provisions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        entity VARCHAR(200) NOT NULL DEFAULT 'Group',
        pretax_income NUMERIC(18,2) NOT NULL DEFAULT 0,
        statutory_rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (statutory_rate_pct >= 0),
        current_tax NUMERIC(18,2) NOT NULL DEFAULT 0,
        deferred_tax NUMERIC(18,2) NOT NULL DEFAULT 0,
        total_tax NUMERIC(18,2) NOT NULL DEFAULT 0,
        effective_rate_pct NUMERIC(9,4) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','finalized')),
        finalized_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tp_provision_period UNIQUE (organization_id, period)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_provision_org ON tp_tax_provisions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_provision_status ON tp_tax_provisions(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tp_reconciliation_items (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        provision_id UUID NOT NULL REFERENCES tp_tax_provisions(id) ON DELETE CASCADE,
        category VARCHAR(120) NOT NULL,
        amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_recon_org ON tp_reconciliation_items(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_tp_recon_provision ON tp_reconciliation_items(organization_id, provision_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS tp_reconciliation_items`);
    await runner.query(`DROP TABLE IF EXISTS tp_tax_provisions`);
    await runner.query(`DROP TABLE IF EXISTS tp_studies`);
    await runner.query(`DROP TABLE IF EXISTS tp_policies`);
  }
}