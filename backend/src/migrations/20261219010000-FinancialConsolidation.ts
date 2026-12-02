import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Financial Consolidation & Intercompany Accounting.
 *
 * Tables:
 *   cons_entities                    - legal entity hierarchy and ownership
 *   cons_trial_balances              - one approved book per entity/period
 *   cons_trial_balance_lines         - account-level debit/credit lines
 *   cons_intercompany_transactions   - one side of an IC balance/transaction
 *   cons_fx_rates                    - closing/average/historical period rates
 *   cons_runs                        - immutable consolidated statement snapshots
 *   cons_eliminations                - elimination entries produced by a run
 */
export class FinancialConsolidation20261219010000 implements MigrationInterface {
  name = 'FinancialConsolidation20261219010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cons_entities (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        country VARCHAR(80),
        functional_currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        parent_id UUID,
        ownership_pct NUMERIC(7,4) NOT NULL DEFAULT 100
          CHECK (ownership_pct >= 0 AND ownership_pct <= 100),
        consolidation_method VARCHAR(20) NOT NULL DEFAULT 'full'
          CHECK (consolidation_method IN ('full','proportionate','equity')),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','inactive')),
        fiscal_year_end VARCHAR(5) NOT NULL DEFAULT '03-31',
        is_holding BOOLEAN NOT NULL DEFAULT FALSE,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cons_entity_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cons_entity_org ON cons_entities(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cons_entity_parent ON cons_entities(organization_id, parent_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cons_trial_balances (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        entity_id UUID NOT NULL REFERENCES cons_entities(id) ON DELETE RESTRICT,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        currency VARCHAR(10) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','submitted','approved','locked')),
        total_debit NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (total_debit >= 0),
        total_credit NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (total_credit >= 0),
        difference NUMERIC(18,2) NOT NULL DEFAULT 0,
        line_count INTEGER NOT NULL DEFAULT 0 CHECK (line_count >= 0),
        submitted_at TIMESTAMPTZ,
        submitted_by VARCHAR(100),
        created_by VARCHAR(100),
        approved_at TIMESTAMPTZ,
        approved_by VARCHAR(100),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cons_tb_entity_period UNIQUE (organization_id, entity_id, period)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cons_tb_org ON cons_trial_balances(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cons_tb_status ON cons_trial_balances(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cons_trial_balance_lines (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        trial_balance_id UUID NOT NULL REFERENCES cons_trial_balances(id) ON DELETE CASCADE,
        account_code VARCHAR(40) NOT NULL,
        account_name VARCHAR(200) NOT NULL,
        account_type VARCHAR(20) NOT NULL
          CHECK (account_type IN ('asset','liability','equity','revenue','expense')),
        debit NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
        credit NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT ck_cons_line_one_side CHECK (
          (debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)
        )
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cons_line_org_tb ON cons_trial_balance_lines(organization_id, trial_balance_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cons_intercompany_transactions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        from_entity_id UUID NOT NULL REFERENCES cons_entities(id) ON DELETE RESTRICT,
        to_entity_id UUID NOT NULL REFERENCES cons_entities(id) ON DELETE RESTRICT,
        doc_type VARCHAR(20) NOT NULL DEFAULT 'invoice'
          CHECK (doc_type IN ('invoice','loan','service','royalty','dividend','other')),
        reference VARCHAR(100) NOT NULL,
        amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
        currency VARCHAR(10) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','matched','disputed','eliminated')),
        matched_transaction_id UUID,
        description TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT ck_cons_ic_distinct CHECK (from_entity_id <> to_entity_id)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cons_ic_org_period ON cons_intercompany_transactions(organization_id, period)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cons_ic_from ON cons_intercompany_transactions(organization_id, from_entity_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cons_ic_to ON cons_intercompany_transactions(organization_id, to_entity_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cons_ic_status ON cons_intercompany_transactions(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cons_fx_rates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        from_currency VARCHAR(10) NOT NULL,
        to_currency VARCHAR(10) NOT NULL,
        rate_type VARCHAR(20) NOT NULL
          CHECK (rate_type IN ('closing','average','historical')),
        rate NUMERIC(18,8) NOT NULL CHECK (rate > 0),
        source VARCHAR(120),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cons_fx_pair UNIQUE (
          organization_id, period, from_currency, to_currency, rate_type
        ),
        CONSTRAINT ck_cons_fx_distinct CHECK (from_currency <> to_currency)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cons_fx_org_period ON cons_fx_rates(organization_id, period)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cons_runs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        base_currency VARCHAR(10) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'calculated'
          CHECK (status IN ('calculated','posted','locked')),
        entity_count INTEGER NOT NULL DEFAULT 0 CHECK (entity_count >= 0),
        elimination_count INTEGER NOT NULL DEFAULT 0 CHECK (elimination_count >= 0),
        total_assets NUMERIC(20,2) NOT NULL DEFAULT 0,
        total_liabilities NUMERIC(20,2) NOT NULL DEFAULT 0,
        total_equity NUMERIC(20,2) NOT NULL DEFAULT 0,
        total_revenue NUMERIC(20,2) NOT NULL DEFAULT 0,
        total_expenses NUMERIC(20,2) NOT NULL DEFAULT 0,
        net_income NUMERIC(20,2) NOT NULL DEFAULT 0,
        minority_interest NUMERIC(20,2) NOT NULL DEFAULT 0,
        translation_reserve NUMERIC(20,2) NOT NULL DEFAULT 0,
        balance_check NUMERIC(20,2) NOT NULL DEFAULT 0,
        warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
        statement JSONB NOT NULL DEFAULT '{}'::jsonb,
        calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        calculated_by VARCHAR(100),
        posted_at TIMESTAMPTZ,
        posted_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cons_run_period UNIQUE (organization_id, period, base_currency)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cons_run_org ON cons_runs(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cons_run_status ON cons_runs(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cons_eliminations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        run_id UUID NOT NULL REFERENCES cons_runs(id) ON DELETE CASCADE,
        kind VARCHAR(30) NOT NULL
          CHECK (kind IN ('intercompany_balance','intercompany_pl','investment','dividend','unrealized_profit','manual')),
        from_entity_id UUID,
        to_entity_id UUID,
        account_code VARCHAR(40),
        account_name VARCHAR(200),
        account_type VARCHAR(20)
          CHECK (account_type IS NULL OR account_type IN ('asset','liability','equity','revenue','expense')),
        amount NUMERIC(20,2) NOT NULL CHECK (amount >= 0),
        description TEXT,
        auto_generated BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cons_elim_org_run ON cons_eliminations(organization_id, run_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS cons_eliminations`);
    await runner.query(`DROP TABLE IF EXISTS cons_runs`);
    await runner.query(`DROP TABLE IF EXISTS cons_fx_rates`);
    await runner.query(`DROP TABLE IF EXISTS cons_intercompany_transactions`);
    await runner.query(`DROP TABLE IF EXISTS cons_trial_balance_lines`);
    await runner.query(`DROP TABLE IF EXISTS cons_trial_balances`);
    await runner.query(`DROP TABLE IF EXISTS cons_entities`);
  }
}
