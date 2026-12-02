import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Corporate purchase-card programme: programmes, masked cards, spend policy
 * rules, imported transactions, policy violations, monthly statements and
 * reconciliation outcomes. Additive only; SQLite builds its schema from the
 * entities. Full PANs are never stored or migrated.
 */
export class PurchaseCards20261230020000 implements MigrationInterface {
  name = 'PurchaseCards20261230020000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pcard_programs (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar(36) NOT NULL,
        name varchar(200) NOT NULL,
        card_network varchar(30) NOT NULL DEFAULT 'visa'
          CHECK (card_network IN ('visa','mastercard','amex','rupay','other')),
        currency varchar(8) NOT NULL DEFAULT 'INR',
        status varchar(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','suspended','closed')),
        statement_cycle_day integer NOT NULL DEFAULT 1
          CHECK (statement_cycle_day >= 1 AND statement_cycle_day <= 28),
        settings jsonb NOT NULL DEFAULT '{}',
        created_by varchar(36),
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pcard_program_org_status ON pcard_programs (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pcard_cards (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar(36) NOT NULL,
        program_id varchar(36) NOT NULL,
        holder_user_id varchar(36),
        cardholder_name varchar(200) NOT NULL,
        card_number_masked varchar(32) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','frozen','closed')),
        monthly_limit numeric(18,2) CHECK (monthly_limit IS NULL OR monthly_limit >= 0),
        daily_limit numeric(18,2) CHECK (daily_limit IS NULL OR daily_limit >= 0),
        per_txn_limit numeric(18,2) CHECK (per_txn_limit IS NULL OR per_txn_limit >= 0),
        currency varchar(8) NOT NULL DEFAULT 'INR',
        expiry_month integer CHECK (expiry_month IS NULL OR (expiry_month >= 1 AND expiry_month <= 12)),
        expiry_year integer CHECK (expiry_year IS NULL OR (expiry_year >= 2000 AND expiry_year <= 2200)),
        created_by varchar(36),
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pcard_card_org_status ON pcard_cards (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pcard_card_holder ON pcard_cards (organization_id, holder_user_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pcard_policy_rules (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar(36) NOT NULL,
        program_id varchar(36),
        name varchar(200) NOT NULL,
        rule_type varchar(30) NOT NULL
          CHECK (rule_type IN ('mcc_blocklist','mcc_allowlist','merchant_blocklist','per_txn_cap','monthly_cap','velocity','split_txn','category_cap')),
        config jsonb NOT NULL DEFAULT '{}',
        severity varchar(10) NOT NULL DEFAULT 'block'
          CHECK (severity IN ('warning','block')),
        is_active boolean NOT NULL DEFAULT true,
        created_by varchar(36),
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pcard_rule_org_active ON pcard_policy_rules (organization_id, is_active)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pcard_rule_program ON pcard_policy_rules (organization_id, program_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pcard_transactions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar(36) NOT NULL,
        card_id varchar(36) NOT NULL,
        program_id varchar(36) NOT NULL,
        merchant_name varchar(250) NOT NULL,
        merchant_mcc varchar(8),
        category varchar(100),
        amount numeric(18,2) NOT NULL CHECK (amount > 0),
        currency varchar(8) NOT NULL DEFAULT 'INR',
        fx_rate numeric(12,4) NOT NULL DEFAULT 1 CHECK (fx_rate > 0),
        amount_base numeric(18,2) NOT NULL,
        txn_at timestamp without time zone NOT NULL,
        posted_at timestamp without time zone,
        status varchar(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','posted','void','disputed')),
        purchase_order_id varchar(36),
        invoice_id varchar(36),
        receipt_url varchar(500),
        description varchar(500),
        metadata jsonb NOT NULL DEFAULT '{}',
        created_by varchar(36),
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pcard_txn_card_date ON pcard_transactions (organization_id, card_id, txn_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pcard_txn_status ON pcard_transactions (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pcard_txn_mcc ON pcard_transactions (organization_id, merchant_mcc)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pcard_violations (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar(36) NOT NULL,
        transaction_id varchar(36),
        rule_id varchar(36) NOT NULL,
        rule_type varchar(30) NOT NULL
          CHECK (rule_type IN ('mcc_blocklist','mcc_allowlist','merchant_blocklist','per_txn_cap','monthly_cap','velocity','split_txn','category_cap')),
        severity varchar(10) NOT NULL CHECK (severity IN ('warning','block')),
        description text NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','acknowledged','waived','resolved')),
        resolved_by varchar(36),
        resolved_at timestamp without time zone,
        resolution_notes text,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pcard_violation_status ON pcard_violations (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pcard_violation_txn ON pcard_violations (organization_id, transaction_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pcard_statements (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar(36) NOT NULL,
        card_id varchar(36) NOT NULL,
        period_start date NOT NULL,
        period_end date NOT NULL,
        opening_balance numeric(18,2) NOT NULL DEFAULT 0,
        spend numeric(18,2) NOT NULL DEFAULT 0,
        credits numeric(18,2) NOT NULL DEFAULT 0,
        payments numeric(18,2) NOT NULL DEFAULT 0,
        closing_balance numeric(18,2) NOT NULL DEFAULT 0,
        txn_count integer NOT NULL DEFAULT 0 CHECK (txn_count >= 0),
        status varchar(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','closed','reconciled')),
        generated_at timestamp without time zone,
        closed_at timestamp without time zone,
        reconciled_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_pcard_statement_window CHECK (period_end >= period_start)
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pcard_statement_card ON pcard_statements (organization_id, card_id, period_start)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pcard_statement_status ON pcard_statements (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pcard_reconciliations (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar(36) NOT NULL,
        statement_id varchar(36) NOT NULL,
        matched_count integer NOT NULL DEFAULT 0 CHECK (matched_count >= 0),
        unmatched_count integer NOT NULL DEFAULT 0 CHECK (unmatched_count >= 0),
        total_amount numeric(18,2) NOT NULL DEFAULT 0,
        matched_amount numeric(18,2) NOT NULL DEFAULT 0,
        match_rate numeric(5,2) NOT NULL DEFAULT 0,
        reconciled_by varchar(36),
        notes text,
        reconciled_at timestamp without time zone NOT NULL DEFAULT NOW(),
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pcard_reconciliation_statement ON pcard_reconciliations (organization_id, statement_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'pcard_reconciliations',
      'pcard_statements',
      'pcard_violations',
      'pcard_transactions',
      'pcard_policy_rules',
      'pcard_cards',
      'pcard_programs',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}