import { MigrationInterface, QueryRunner } from 'typeorm';

export class GeneralLedgerSchema20261219000000 implements MigrationInterface {
  name = 'GeneralLedgerSchema20261219000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE gl_account_type AS ENUM ('asset', 'liability', 'equity', 'revenue', 'expense', 'cost_of_goods_sold');
    `);
    await queryRunner.query(`
      CREATE TYPE gl_account_status AS ENUM ('active', 'inactive', 'deprecated');
    `);
    await queryRunner.query(`
      CREATE TYPE journal_entry_status AS ENUM ('draft', 'posted', 'reversed', 'voided');
    `);
    await queryRunner.query(`
      CREATE TYPE journal_entry_source AS ENUM ('manual', 'ap_invoice', 'ar_invoice', 'payment', 'adjustment', 'closing', 'system');
    `);
    await queryRunner.query(`
      CREATE TYPE line_side AS ENUM ('debit', 'credit');
    `);
    await queryRunner.query(`
      CREATE TYPE gl_period_status AS ENUM ('open', 'closing', 'closed', 'locked');
    `);

    await queryRunner.query(`
      CREATE TABLE gl_accounts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        account_type gl_account_type NOT NULL,
        normal_balance VARCHAR(10) NOT NULL DEFAULT 'debit',
        is_active BOOLEAN NOT NULL DEFAULT true,
        status gl_account_status NOT NULL DEFAULT 'active',
        parent_id UUID,
        level INTEGER NOT NULL DEFAULT 0,
        is_posting_allowed BOOLEAN NOT NULL DEFAULT false,
        opening_balance DECIMAL(18,2) NOT NULL DEFAULT 0,
        current_balance DECIMAL(18,2) NOT NULL DEFAULT 0,
        currency_code VARCHAR(8) NOT NULL DEFAULT 'INR',
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT gl_accounts_org_code_unique UNIQUE (organization_id, code)
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_gl_accounts_org ON gl_accounts(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_gl_accounts_org_type ON gl_accounts(organization_id, account_type);`);
    await queryRunner.query(`CREATE INDEX idx_gl_accounts_org_status ON gl_accounts(organization_id, status);`);
    await queryRunner.query(`CREATE INDEX idx_gl_accounts_parent ON gl_accounts(parent_id);`);
    await queryRunner.query(`CREATE INDEX idx_gl_accounts_org_level ON gl_accounts(organization_id, level);`);
    await queryRunner.query(`
      ALTER TABLE gl_accounts
        ADD CONSTRAINT fk_gl_accounts_parent
        FOREIGN KEY (parent_id) REFERENCES gl_accounts(id) ON DELETE SET NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE gl_periods (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(20) NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        status gl_period_status NOT NULL DEFAULT 'open',
        is_adjustment_period BOOLEAN NOT NULL DEFAULT false,
        closed_by VARCHAR(100),
        closed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT gl_periods_org_code_unique UNIQUE (organization_id, code),
        CONSTRAINT gl_periods_date_range UNIQUE (organization_id, start_date, end_date),
        CONSTRAINT gl_periods_start_before_end CHECK (end_date >= start_date)
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_gl_periods_org ON gl_periods(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_gl_periods_org_status ON gl_periods(organization_id, status);`);
    await queryRunner.query(`CREATE INDEX idx_gl_periods_org_dates ON gl_periods(organization_id, start_date, end_date);`);

    await queryRunner.query(`
      CREATE TABLE gl_journal_entries (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        entry_number VARCHAR(40) NOT NULL,
        status journal_entry_status NOT NULL DEFAULT 'draft',
        source journal_entry_source NOT NULL DEFAULT 'manual',
        entry_date DATE NOT NULL,
        posting_date DATE NOT NULL,
        reference VARCHAR(100),
        description TEXT,
        total_debit DECIMAL(18,2) NOT NULL DEFAULT 0,
        total_credit DECIMAL(18,2) NOT NULL DEFAULT 0,
        line_count INTEGER NOT NULL DEFAULT 0,
        source_document VARCHAR(100),
        source_document_id UUID,
        created_by VARCHAR(100) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        posted_by VARCHAR(100),
        posted_at TIMESTAMPTZ,
        reversed_by VARCHAR(100),
        reversed_at TIMESTAMPTZ,
        reversing_entry_id UUID,
        CONSTRAINT gl_journal_entries_org_entry_unique UNIQUE (organization_id, entry_number)
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_gl_journal_entries_org ON gl_journal_entries(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_gl_journal_entries_org_status ON gl_journal_entries(organization_id, status);`);
    await queryRunner.query(`CREATE INDEX idx_gl_journal_entries_org_date ON gl_journal_entries(organization_id, entry_date);`);
    await queryRunner.query(`CREATE INDEX idx_gl_journal_entries_org_source ON gl_journal_entries(organization_id, source);`);
    await queryRunner.query(`CREATE INDEX idx_gl_journal_entries_reversing ON gl_journal_entries(reversing_entry_id);`);
    await queryRunner.query(`
      ALTER TABLE gl_journal_entries
        ADD CONSTRAINT fk_gl_journal_entries_reversing
        FOREIGN KEY (reversing_entry_id) REFERENCES gl_journal_entries(id) ON DELETE SET NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE gl_journal_lines (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        journal_entry_id UUID NOT NULL,
        account_id UUID NOT NULL,
        line_no INTEGER NOT NULL,
        side line_side NOT NULL,
        amount DECIMAL(18,2) NOT NULL,
        memo TEXT,
        tracking_category VARCHAR(80),
        tracking_value VARCHAR(80),
        transaction_date DATE NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_gl_journal_lines_entry FOREIGN KEY (journal_entry_id) REFERENCES gl_journal_entries(id) ON DELETE CASCADE,
        CONSTRAINT fk_gl_journal_lines_account FOREIGN KEY (account_id) REFERENCES gl_accounts(id)
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_gl_journal_lines_org ON gl_journal_lines(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_gl_journal_lines_entry ON gl_journal_lines(journal_entry_id);`);
    await queryRunner.query(`CREATE INDEX idx_gl_journal_lines_org_account ON gl_journal_lines(organization_id, account_id);`);
    await queryRunner.query(`CREATE INDEX idx_gl_journal_lines_org_date ON gl_journal_lines(organization_id, transaction_date);`);

    await queryRunner.query(`
      CREATE TABLE gl_balances (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        account_id UUID NOT NULL,
        period_id UUID NOT NULL,
        opening_balance DECIMAL(18,2) NOT NULL DEFAULT 0,
        debit_turnover DECIMAL(18,2) NOT NULL DEFAULT 0,
        credit_turnover DECIMAL(18,2) NOT NULL DEFAULT 0,
        closing_balance DECIMAL(18,2) NOT NULL DEFAULT 0,
        as_of_date DATE NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT gl_balances_org_account_period_unique UNIQUE (organization_id, account_id, period_id),
        CONSTRAINT fk_gl_balances_account FOREIGN KEY (account_id) REFERENCES gl_accounts(id),
        CONSTRAINT fk_gl_balances_period FOREIGN KEY (period_id) REFERENCES gl_periods(id)
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_gl_balances_org ON gl_balances(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_gl_balances_org_period ON gl_balances(organization_id, period_id);`);
    await queryRunner.query(`CREATE INDEX idx_gl_balances_org_account ON gl_balances(organization_id, account_id);`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS gl_balances;`);
    await queryRunner.query(`DROP TABLE IF EXISTS gl_journal_lines;`);
    await queryRunner.query(`DROP TABLE IF EXISTS gl_journal_entries;`);
    await queryRunner.query(`DROP TABLE IF EXISTS gl_periods;`);
    await queryRunner.query(`DROP TABLE IF EXISTS gl_accounts;`);
    await queryRunner.query(`DROP TYPE IF EXISTS gl_period_status;`);
    await queryRunner.query(`DROP TYPE IF EXISTS line_side;`);
    await queryRunner.query(`DROP TYPE IF EXISTS journal_entry_source;`);
    await queryRunner.query(`DROP TYPE IF EXISTS journal_entry_status;`);
    await queryRunner.query(`DROP TYPE IF EXISTS gl_account_status;`);
    await queryRunner.query(`DROP TYPE IF EXISTS gl_account_type;`);
  }
}
