import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Contract Lifecycle Management.
 *
 * Creates the agreement ledger: reusable templates, agreement instances with
 * a controlled status machine, the obligation register, the amendment trail
 * and the approval chain.
 */
export class ClmAgreements20261130250000 implements MigrationInterface {
  name = 'ClmAgreements20261130250000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS clm_templates (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(200) NOT NULL,
      agreement_type varchar(20) NOT NULL DEFAULT 'supply',
      description text NOT NULL DEFAULT '',
      clauses text NOT NULL DEFAULT '[]',
      default_term_days integer NOT NULL DEFAULT 30,
      default_notice_days integer NOT NULL DEFAULT 30,
      default_payment_terms_days integer NOT NULL DEFAULT 0,
      default_auto_renew boolean NOT NULL DEFAULT false,
      default_governing_law varchar(100) NOT NULL DEFAULT '',
      is_active boolean NOT NULL DEFAULT true,
      created_by uuid,
      updated_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_clm_template_type" CHECK (agreement_type IN ('supply','non_disclosure','service','distribution','manufacturing','framework','lease','other'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_clm_template_name" ON clm_templates (organization_id, name)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS clm_agreements (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      agreement_number varchar(80) NOT NULL,
      title varchar(300) NOT NULL,
      agreement_type varchar(20) NOT NULL DEFAULT 'supply',
      counterparty_role varchar(20) NOT NULL DEFAULT 'supplier',
      counterparty_id uuid,
      counterparty_name varchar(300) NOT NULL DEFAULT '',
      counterparty_email varchar(300) NOT NULL DEFAULT '',
      status varchar(20) NOT NULL DEFAULT 'draft',
      template_id uuid,
      start_date date,
      end_date date,
      notice_period_days integer NOT NULL DEFAULT 30,
      auto_renew boolean NOT NULL DEFAULT false,
      contract_value numeric(15,2) NOT NULL DEFAULT 0,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      payment_terms_days integer NOT NULL DEFAULT 0,
      governing_law varchar(100) NOT NULL DEFAULT '',
      description text NOT NULL DEFAULT '',
      clauses text NOT NULL DEFAULT '{}',
      document_url varchar(500) NOT NULL DEFAULT '',
      document_name varchar(300) NOT NULL DEFAULT '',
      notes text NOT NULL DEFAULT '',
      termination_reason varchar(500) NOT NULL DEFAULT '',
      owner_user_id uuid,
      owner_name varchar(200) NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_by uuid,
      updated_by uuid,
      activated_at timestamp,
      approved_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_clm_agreement_status" CHECK (status IN ('draft','in_review','approved','active','expired','terminated')),
      CONSTRAINT "CHK_clm_agreement_type" CHECK (agreement_type IN ('supply','non_disclosure','service','distribution','manufacturing','framework','lease','other')),
      CONSTRAINT "CHK_clm_agreement_party" CHECK (counterparty_role IN ('supplier','customer','partner','internal')),
      CONSTRAINT "CHK_clm_agreement_dates" CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_clm_agreement_number" ON clm_agreements (organization_id, agreement_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_clm_agreement_org_status" ON clm_agreements (organization_id, status, end_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_clm_agreement_counterparty" ON clm_agreements (organization_id, counterparty_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS clm_obligations (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      agreement_id uuid NOT NULL,
      title varchar(300) NOT NULL,
      description text NOT NULL DEFAULT '',
      party varchar(20) NOT NULL DEFAULT 'internal',
      due_date date,
      recurrence varchar(20) NOT NULL DEFAULT 'once',
      status varchar(20) NOT NULL DEFAULT 'pending',
      evidence_reference varchar(300) NOT NULL DEFAULT '',
      completion_notes text NOT NULL DEFAULT '',
      penalty_amount numeric(15,2) NOT NULL DEFAULT 0,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      owner_user_id uuid,
      owner_name varchar(200) NOT NULL DEFAULT '',
      completed_at timestamp,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_clm_obligation_status" CHECK (status IN ('pending','in_progress','met','overdue','waived')),
      CONSTRAINT "CHK_clm_obligation_party" CHECK (party IN ('supplier','customer','partner','internal'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_clm_obligation_org_due" ON clm_obligations (organization_id, status, due_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_clm_obligation_agreement" ON clm_obligations (agreement_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS clm_amendments (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      agreement_id uuid NOT NULL,
      amendment_number integer NOT NULL DEFAULT 1,
      summary varchar(500) NOT NULL,
      changes text NOT NULL DEFAULT '{}',
      effective_date date,
      document_url varchar(500) NOT NULL DEFAULT '',
      created_by uuid,
      created_by_name varchar(200) NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_clm_amendment_number" CHECK (amendment_number > 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_clm_amendment_agreement" ON clm_amendments (agreement_id, amendment_number)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS clm_approval_steps (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      agreement_id uuid NOT NULL,
      step_order integer NOT NULL DEFAULT 1,
      label varchar(200) NOT NULL,
      approver_role varchar(40) NOT NULL DEFAULT 'org_admin',
      status varchar(20) NOT NULL DEFAULT 'pending',
      decided_by uuid,
      decided_by_name varchar(200) NOT NULL DEFAULT '',
      decided_at timestamp,
      comment text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_clm_approval_status" CHECK (status IN ('pending','approved','rejected','skipped'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_clm_approval_agreement" ON clm_approval_steps (agreement_id, step_order)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS clm_approval_steps');
    await runner.query('DROP TABLE IF EXISTS clm_amendments');
    await runner.query('DROP TABLE IF EXISTS clm_obligations');
    await runner.query('DROP TABLE IF EXISTS clm_agreements');
    await runner.query('DROP TABLE IF EXISTS clm_templates');
  }
}
