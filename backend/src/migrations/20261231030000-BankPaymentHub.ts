import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bank Payment Hub & Connectivity.
 *
 * Tables:
 *   bank_accounts          - company bank account registry
 *   bank_connections       - EBICS / host-to-host / API / SWIFT connectivity
 *   payment_files          - batch payment files (ISO 20022-style)
 *   payment_instructions   - individual payments within a batch
 *   bank_statements        - received bank statements (camt.053-style)
 *   statement_transactions - parsed statement transactions
 *   payment_reconciliations - payment-to-statement reconciliation links
 */
export class BankPaymentHub20261231030000 implements MigrationInterface {
  name = 'BankPaymentHub20261231030000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bank_accounts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        bank_name VARCHAR(60) NOT NULL,
        account_number VARCHAR(60) NOT NULL,
        iban VARCHAR(34),
        swift_bic VARCHAR(11),
        routing_number VARCHAR(20),
        currency VARCHAR(10) NOT NULL,
        account_type VARCHAR(20) NOT NULL DEFAULT 'operating'
          CHECK (account_type IN ('operating','savings','deposit','foreign_currency')),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','frozen','closed','pending')),
        current_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        available_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        default_account BOOLEAN NOT NULL DEFAULT FALSE,
        last_statement_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_bank_account_number UNIQUE (organization_id, account_number)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_bank_account_org ON bank_accounts(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_bank_account_status ON bank_accounts(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_bank_account_currency ON bank_accounts(organization_id, currency)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bank_connections (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        bank_account_id UUID NOT NULL REFERENCES bank_accounts(id) ON DELETE RESTRICT,
        channel VARCHAR(20) NOT NULL
          CHECK (channel IN ('ebics','host_to_host','api','file','swift')),
        endpoint_url VARCHAR(300) NOT NULL,
        subscriber_id VARCHAR(100),
        operator_id VARCHAR(100),
        partner_id VARCHAR(100),
        credentials_ref VARCHAR(100),
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('connected','disconnected','error','pending')),
        last_connected_at TIMESTAMPTZ,
        last_error TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_bank_connection_org ON bank_connections(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_bank_connection_status ON bank_connections(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_bank_connection_account ON bank_connections(organization_id, bank_account_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS payment_files (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        bank_account_id UUID NOT NULL REFERENCES bank_accounts(id) ON DELETE RESTRICT,
        file_name VARCHAR(60) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','generated','sent','acknowledged','rejected')),
        payment_count INTEGER NOT NULL DEFAULT 0,
        total_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        currency VARCHAR(10) NOT NULL,
        file_content TEXT,
        bank_reference VARCHAR(100),
        sent_at TIMESTAMPTZ,
        acknowledged_at TIMESTAMPTZ,
        error_message TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_payment_file_org ON payment_files(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_payment_file_status ON payment_files(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_payment_file_account ON payment_files(organization_id, bank_account_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS payment_instructions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        payment_file_id UUID,
        payment_reference VARCHAR(60) NOT NULL,
        beneficiary_name VARCHAR(200) NOT NULL,
        beneficiary_account VARCHAR(60) NOT NULL,
        beneficiary_iban VARCHAR(34),
        beneficiary_swift VARCHAR(11),
        beneficiary_bank VARCHAR(100),
        currency VARCHAR(10) NOT NULL,
        amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
        value_date TIMESTAMPTZ NOT NULL,
        instruction_type VARCHAR(30) NOT NULL DEFAULT 'credit_transfer',
        remittance_info TEXT,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','approved','in_payment','executed','failed','reversed')),
        bank_reference VARCHAR(100),
        executed_at TIMESTAMPTZ,
        failure_reason TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_payment_instruction_org ON payment_instructions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_payment_instruction_status ON payment_instructions(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_payment_instruction_file ON payment_instructions(organization_id, payment_file_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bank_statements (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        bank_account_id UUID NOT NULL REFERENCES bank_accounts(id) ON DELETE RESTRICT,
        statement_number VARCHAR(40) NOT NULL,
        statement_date TIMESTAMPTZ NOT NULL,
        opening_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        closing_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        currency VARCHAR(10) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','reconciled','closed')),
        file_content TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_bank_statement_number UNIQUE (organization_id, bank_account_id, statement_number)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_bank_statement_org ON bank_statements(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_bank_statement_status ON bank_statements(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_bank_statement_date ON bank_statements(organization_id, statement_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_bank_statement_account ON bank_statements(organization_id, bank_account_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS statement_transactions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        statement_id UUID NOT NULL REFERENCES bank_statements(id) ON DELETE RESTRICT,
        bank_reference VARCHAR(100) NOT NULL,
        transaction_date TIMESTAMPTZ NOT NULL,
        value_date TIMESTAMPTZ NOT NULL,
        debit_credit VARCHAR(4) NOT NULL CHECK (debit_credit IN ('DBIT','CRDT')),
        amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
        currency VARCHAR(10) NOT NULL,
        counterparty_name VARCHAR(200),
        counterparty_account VARCHAR(60),
        bank_transaction_code VARCHAR(20),
        remittance_info TEXT,
        balance_after NUMERIC(18,2) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'unmatched'
          CHECK (status IN ('matched','partial','unmatched')),
        matched_payment_id UUID,
        matched_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_stmt_txn_org ON statement_transactions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_stmt_txn_statement ON statement_transactions(organization_id, statement_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_stmt_txn_date ON statement_transactions(organization_id, transaction_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_stmt_txn_status ON statement_transactions(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS payment_reconciliations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        payment_instruction_id UUID NOT NULL REFERENCES payment_instructions(id) ON DELETE RESTRICT,
        statement_transaction_id UUID NOT NULL REFERENCES statement_transactions(id) ON DELETE RESTRICT,
        amount_matched NUMERIC(18,2) NOT NULL CHECK (amount_matched > 0),
        status VARCHAR(20) NOT NULL DEFAULT 'matched'
          CHECK (status IN ('matched','partial','unmatched')),
        reconciled_at TIMESTAMPTZ NOT NULL,
        reconciled_by VARCHAR(100),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_payment_reconciliation_org ON payment_reconciliations(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_payment_reconciliation_status ON payment_reconciliations(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_payment_reconciliation_payment ON payment_reconciliations(organization_id, payment_instruction_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_payment_reconciliation_stmt_txn ON payment_reconciliations(organization_id, statement_transaction_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS payment_reconciliations`);
    await runner.query(`DROP TABLE IF EXISTS statement_transactions`);
    await runner.query(`DROP TABLE IF EXISTS bank_statements`);
    await runner.query(`DROP TABLE IF EXISTS payment_instructions`);
    await runner.query(`DROP TABLE IF EXISTS payment_files`);
    await runner.query(`DROP TABLE IF EXISTS bank_connections`);
    await runner.query(`DROP TABLE IF EXISTS bank_accounts`);
  }
}
