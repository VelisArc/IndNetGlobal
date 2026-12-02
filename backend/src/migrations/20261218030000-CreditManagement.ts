import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * B2B credit control: policy, customer accounts, exposure ledger, holds and
 * limit reviews. Additive only; SQLite uses entity-driven synchronize.
 */
export class CreditManagement20261218030000 implements MigrationInterface {
  name = 'CreditManagement20261218030000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS credit_policies (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(240) NOT NULL,
        currency varchar(3) NOT NULL DEFAULT 'INR',
        auto_hold_threshold_pct numeric(5,2) NOT NULL DEFAULT 90
          CHECK (auto_hold_threshold_pct > 0 AND auto_hold_threshold_pct <= 100),
        review_required_over_pct numeric(5,2) NOT NULL DEFAULT 100
          CHECK (review_required_over_pct > 0 AND review_required_over_pct <= 100),
        grace_days integer NOT NULL DEFAULT 0 CHECK (grace_days >= 0),
        default_payment_terms_days integer NOT NULL DEFAULT 30 CHECK (default_payment_terms_days >= 0),
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','inactive')),
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_credit_policy_thresholds" CHECK (review_required_over_pct >= auto_hold_threshold_pct)
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_credit_policy_org_status ON credit_policies (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS credit_accounts (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        account_number varchar(40) NOT NULL,
        customer_id uuid NOT NULL,
        customer_name varchar(240) NOT NULL DEFAULT '',
        currency varchar(3) NOT NULL DEFAULT 'INR',
        credit_limit numeric(18,2) NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
        current_exposure numeric(18,2) NOT NULL DEFAULT 0 CHECK (current_exposure >= 0),
        payment_terms_days integer NOT NULL DEFAULT 30 CHECK (payment_terms_days >= 0),
        risk_rating varchar(12) NOT NULL DEFAULT 'low'
          CHECK (risk_rating IN ('low','medium','high','critical')),
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','suspended','closed')),
        hold_state varchar(12) NOT NULL DEFAULT 'none'
          CHECK (hold_state IN ('none','manual_hold','auto_hold')),
        last_review_at date,
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_credit_account_number ON credit_accounts (organization_id, account_number)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_credit_account_customer ON credit_accounts (organization_id, customer_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_credit_account_org_status ON credit_accounts (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_credit_account_org_hold ON credit_accounts (organization_id, hold_state)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS credit_transactions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        txn_number varchar(40) NOT NULL,
        account_id uuid NOT NULL REFERENCES credit_accounts(id) ON DELETE CASCADE,
        txn_type varchar(16) NOT NULL
          CHECK (txn_type IN ('charge','payment','limit_change','adjustment','hold','release')),
        amount numeric(18,2) NOT NULL DEFAULT 0,
        exposure_after numeric(18,2) NOT NULL DEFAULT 0 CHECK (exposure_after >= 0),
        reference_type varchar(40) NOT NULL DEFAULT '',
        reference_id uuid,
        note text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_credit_txn_number ON credit_transactions (organization_id, txn_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_credit_txn_account ON credit_transactions (organization_id, account_id, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS credit_holds (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        hold_number varchar(40) NOT NULL,
        account_id uuid NOT NULL REFERENCES credit_accounts(id) ON DELETE CASCADE,
        hold_type varchar(12) NOT NULL CHECK (hold_type IN ('manual','auto')),
        reason text NOT NULL DEFAULT '',
        status varchar(12) NOT NULL DEFAULT 'active' CHECK (status IN ('active','released')),
        placed_by uuid,
        released_by uuid,
        released_at timestamptz,
        release_reason text NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_credit_hold_number ON credit_holds (organization_id, hold_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_credit_hold_account ON credit_holds (organization_id, account_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS credit_reviews (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        review_number varchar(40) NOT NULL,
        account_id uuid NOT NULL REFERENCES credit_accounts(id) ON DELETE CASCADE,
        current_limit numeric(18,2) NOT NULL DEFAULT 0 CHECK (current_limit >= 0),
        requested_limit numeric(18,2) NOT NULL DEFAULT 0 CHECK (requested_limit >= 0),
        reason text NOT NULL DEFAULT '',
        status varchar(12) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','approved','rejected')),
        requested_by uuid,
        decided_by uuid,
        decided_at timestamptz,
        applied_at timestamptz,
        decision_note text NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_credit_review_number ON credit_reviews (organization_id, review_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_credit_review_account ON credit_reviews (organization_id, account_id, status)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS credit_reviews`);
    await runner.query(`DROP TABLE IF EXISTS credit_holds`);
    await runner.query(`DROP TABLE IF EXISTS credit_transactions`);
    await runner.query(`DROP TABLE IF EXISTS credit_accounts`);
    await runner.query(`DROP TABLE IF EXISTS credit_policies`);
  }
}
