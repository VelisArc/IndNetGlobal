import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bank Reconciliation: statements, transactions, matching rules, matches, sessions.
 */
export class BankReconciliation20261204091000 implements MigrationInterface {
  name = 'BankReconciliation20261204091000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS bank_statements (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      reference varchar(60) NOT NULL,
      account_number varchar(40) NOT NULL,
      currency varchar(20) NOT NULL DEFAULT 'INR',
      statement_date date NOT NULL,
      from_date date,
      to_date date,
      opening_balance numeric(15,2) NOT NULL DEFAULT 0,
      closing_balance numeric(15,2) NOT NULL DEFAULT 0,
      status varchar(24) NOT NULL DEFAULT 'draft',
      file_metadata text NOT NULL DEFAULT '{}',
      import_error text NOT NULL DEFAULT '',
      transaction_count integer NOT NULL DEFAULT 0,
      reconciliation_summary text NOT NULL DEFAULT '{}',
      uploaded_by text NOT NULL DEFAULT '',
      imported_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_bank_statement_status" CHECK (status IN ('draft','imported','reconciled','archived'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_bank_statement_ref" ON bank_statements (organization_id, reference)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_bank_statement_org_status" ON bank_statements (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_bank_statement_account" ON bank_statements (organization_id, account_number)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS bank_transactions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      bank_statement_id uuid NOT NULL REFERENCES bank_statements(id) ON DELETE CASCADE,
      transaction_ref varchar(30) NOT NULL,
      transaction_date date NOT NULL,
      type varchar(10) NOT NULL DEFAULT 'credit',
      amount numeric(15,2) NOT NULL DEFAULT 0,
      description varchar(500) NOT NULL DEFAULT '',
      counterparty_name varchar(200) NOT NULL DEFAULT '',
      counterparty_account varchar(50) NOT NULL DEFAULT '',
      cheque_number varchar(40) NOT NULL DEFAULT '',
      utr_number varchar(40) NOT NULL DEFAULT '',
      status varchar(24) NOT NULL DEFAULT 'unreconciled',
      raw_record text NOT NULL DEFAULT '{}',
      matched_invoice_id uuid,
      matched_payment_id uuid,
      matched_amount numeric(15,2) NOT NULL DEFAULT 0,
      matched_at timestamp,
      match_reason text NOT NULL DEFAULT '',
      match_confidence integer NOT NULL DEFAULT 0,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_bank_transaction_type" CHECK (type IN ('credit','debit')),
      CONSTRAINT "CHK_bank_transaction_status" CHECK (status IN ('unreconciled','matched','matched_partial','ignored'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_bank_transaction_statement" ON bank_transactions (bank_statement_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_bank_transaction_org_date" ON bank_transactions (organization_id, transaction_date, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_bank_transaction_status" ON bank_transactions (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_bank_transaction_utr" ON bank_transactions (utr_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_bank_transaction_cheque" ON bank_transactions (cheque_number)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS reconciliation_rules (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      rule_name varchar(120) NOT NULL,
      description text NOT NULL DEFAULT '',
      match_type varchar(40) NOT NULL DEFAULT 'exact_amount',
      match_config text NOT NULL DEFAULT '{}',
      action varchar(20) NOT NULL DEFAULT 'auto_match',
      amount_tolerance numeric(10,2) NOT NULL DEFAULT 0,
      priority integer NOT NULL DEFAULT 0,
      is_enabled boolean NOT NULL DEFAULT true,
      match_count integer NOT NULL DEFAULT 0,
      created_by text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_recon_rule_match_type" CHECK (match_type IN ('exact_amount','amount_tolerance','utr','cheque','counterparty_name','reference_contains','date_range')),
      CONSTRAINT "CHK_recon_rule_action" CHECK (action IN ('auto_match','suggest_match','ignore'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_recon_rule_name" ON reconciliation_rules (organization_id, rule_name)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_recon_rule_org_enabled" ON reconciliation_rules (organization_id, is_enabled)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS reconciliation_matches (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      reconciliation_session_id uuid NOT NULL,
      bank_transaction_id uuid NOT NULL REFERENCES bank_transactions(id) ON DELETE CASCADE,
      matched_document_id uuid NOT NULL,
      matched_document_type varchar(40) NOT NULL DEFAULT '',
      matched_document_number varchar(40) NOT NULL DEFAULT '',
      matched_amount numeric(15,2) NOT NULL DEFAULT 0,
      match_type varchar(20) NOT NULL DEFAULT 'manual',
      match_confidence integer NOT NULL DEFAULT 100,
      match_reason text NOT NULL DEFAULT '',
      matched_by text NOT NULL DEFAULT '',
      matched_at timestamp,
      deleted_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_recon_match_type" CHECK (match_type IN ('auto','manual','rule_based'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_recon_match_session" ON reconciliation_matches (reconciliation_session_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_recon_match_bank_tx" ON reconciliation_matches (bank_transaction_id)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_recon_match_bank_tx" ON reconciliation_matches (bank_transaction_id) WHERE deleted_at IS NULL`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS reconciliation_sessions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      bank_statement_id uuid NOT NULL REFERENCES bank_statements(id) ON DELETE CASCADE,
      status varchar(24) NOT NULL DEFAULT 'open',
      statement_opening_balance numeric(15,2) NOT NULL DEFAULT 0,
      statement_closing_balance numeric(15,2) NOT NULL DEFAULT 0,
      matched_amount numeric(15,2) NOT NULL DEFAULT 0,
      unmatched_amount numeric(15,2) NOT NULL DEFAULT 0,
      total_transactions integer NOT NULL DEFAULT 0,
      matched_transactions integer NOT NULL DEFAULT 0,
      summary text NOT NULL DEFAULT '{}',
      started_by text NOT NULL DEFAULT '',
      completed_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_recon_session_status" CHECK (status IN ('open','matching','completed','closed'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_recon_session_org_status" ON reconciliation_sessions (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_recon_session_bank_stmt" ON reconciliation_sessions (bank_statement_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS reconciliation_sessions');
    await runner.query('DROP TABLE IF EXISTS reconciliation_matches');
    await runner.query('DROP TABLE IF EXISTS reconciliation_rules');
    await runner.query('DROP TABLE IF EXISTS bank_transactions');
    await runner.query('DROP TABLE IF EXISTS bank_statements');
  }
}
