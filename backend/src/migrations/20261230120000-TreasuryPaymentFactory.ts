import { MigrationInterface, QueryRunner } from 'typeorm';

/** Treasury Payment Factory & Payment Hub schema. */
export class TreasuryPaymentFactory20261230120000 implements MigrationInterface {
  name = 'TreasuryPaymentFactory20261230120000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`
      CREATE TABLE IF NOT EXISTS payment_mandates (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id character varying(100) NOT NULL,
        mandate_code character varying(40) NOT NULL,
        beneficiary_name character varying(200) NOT NULL,
        beneficiary_account character varying(60),
        beneficiary_bank character varying(200),
        beneficiary_bic_swift character varying(20),
        beneficiary_iban character varying(34),
        currency character varying(10) NOT NULL DEFAULT 'INR',
        amount numeric(16,2),
        payment_frequency character varying(20) NOT NULL DEFAULT 'on_demand',
        purpose character varying(80),
        reference_template character varying(120),
        is_active boolean NOT NULL DEFAULT true,
        notes text,
        created_at timestamp with time zone NOT NULL DEFAULT now(),
        updated_at timestamp with time zone NOT NULL DEFAULT now()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payment_mandates_organization_id ON payment_mandates (organization_id);`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_payment_mandates_org_code ON payment_mandates (organization_id, mandate_code);`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payment_mandates_org_active ON payment_mandates (organization_id, is_active);`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payment_mandates_org_purpose ON payment_mandates (organization_id, purpose);`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bank_profiles (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id character varying(100) NOT NULL,
        bank_code character varying(40) NOT NULL,
        bank_name character varying(200) NOT NULL,
        bic_swift character varying(20),
        our_iban character varying(34),
        protocol character varying(20) NOT NULL DEFAULT 'MANUAL',
        endpoint_url character varying(500),
        credentials_ref character varying(200),
        is_active boolean NOT NULL DEFAULT true,
        notes text,
        created_at timestamp with time zone NOT NULL DEFAULT now(),
        updated_at timestamp with time zone NOT NULL DEFAULT now()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_bank_profiles_organization_id ON bank_profiles (organization_id);`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_bank_profiles_org_code ON bank_profiles (organization_id, bank_code);`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_bank_profiles_org_active ON bank_profiles (organization_id, is_active);`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS payment_runs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id character varying(100) NOT NULL,
        run_number character varying(60) NOT NULL,
        run_status character varying(40) NOT NULL DEFAULT 'draft',
        total_amount numeric(18,2) NOT NULL DEFAULT 0,
        total_count integer NOT NULL DEFAULT 0,
        currency character varying(10) NOT NULL DEFAULT 'INR',
        bank_profile_id uuid,
        approved_by character varying(100),
        approved_at timestamp with time zone,
        released_by character varying(100),
        released_at timestamp with time zone,
        executed_by character varying(100),
        executed_at timestamp with time zone,
        file_id uuid,
        notes text,
        created_at timestamp with time zone NOT NULL DEFAULT now(),
        updated_at timestamp with time zone NOT NULL DEFAULT now()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payment_runs_organization_id ON payment_runs (organization_id);`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_payment_runs_org_number ON payment_runs (organization_id, run_number);`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payment_runs_org_status ON payment_runs (organization_id, run_status);`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payment_runs_org_created ON payment_runs (organization_id, created_at);`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id character varying(100) NOT NULL,
        payment_number character varying(60) NOT NULL,
        run_id uuid,
        mandate_id uuid,
        payment_status character varying(40) NOT NULL DEFAULT 'scheduled',
        beneficiary_name character varying(200) NOT NULL,
        beneficiary_account character varying(60),
        beneficiary_bank character varying(200),
        beneficiary_bic_swift character varying(20),
        beneficiary_iban character varying(34),
        amount numeric(16,2) NOT NULL,
        currency character varying(10) NOT NULL DEFAULT 'INR',
        purpose character varying(80),
        payment_reference character varying(120),
        end_to_end_id character varying(120),
        mandated_execution_date date,
        executed_at timestamp with time zone,
        confirmation_reference character varying(120),
        confirmation_at timestamp with time zone,
        rejection_reason text,
        bank_profile_id uuid,
        notes text,
        created_at timestamp with time zone NOT NULL DEFAULT now(),
        updated_at timestamp with time zone NOT NULL DEFAULT now()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payments_organization_id ON payments (organization_id);`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_payments_org_number ON payments (organization_id, payment_number);`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payments_org_run ON payments (organization_id, run_id);`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payments_org_mandate ON payments (organization_id, mandate_id);`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payments_org_status ON payments (organization_id, payment_status);`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payments_org_exec_date ON payments (organization_id, mandated_execution_date);`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS payment_files (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id character varying(100) NOT NULL,
        file_name character varying(120) NOT NULL,
        run_id uuid NOT NULL,
        record_count integer NOT NULL DEFAULT 0,
        total_amount numeric(18,2) NOT NULL DEFAULT 0,
        file_status character varying(30) NOT NULL DEFAULT 'generated',
        file_content text NOT NULL,
        transmitted_at timestamp with time zone,
        acknowledged_at timestamp with time zone,
        rejection_reason text,
        created_at timestamp with time zone NOT NULL DEFAULT now(),
        updated_at timestamp with time zone NOT NULL DEFAULT now()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payment_files_organization_id ON payment_files (organization_id);`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_payment_files_org_name ON payment_files (organization_id, file_name);`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payment_files_org_run ON payment_files (organization_id, run_id);`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payment_files_org_status ON payment_files (organization_id, file_status);`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS payment_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id character varying(100) NOT NULL,
        payment_id uuid,
        run_id uuid,
        action character varying(80) NOT NULL,
        detail text,
        actor_id character varying(100),
        created_at timestamp with time zone NOT NULL DEFAULT now()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payment_events_organization_id ON payment_events (organization_id);`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payment_events_org_payment ON payment_events (organization_id, payment_id);`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_payment_events_org_run ON payment_events (organization_id, run_id);`);

    // Foreign keys (added after all tables exist to avoid circular dependency).
    await runner.query(`ALTER TABLE payment_runs ADD CONSTRAINT IF NOT EXISTS FK_payment_runs_bank_profile FOREIGN KEY (bank_profile_id) REFERENCES bank_profiles(id);`);
    await runner.query(`ALTER TABLE payment_runs ADD CONSTRAINT IF NOT EXISTS FK_payment_runs_file FOREIGN KEY (file_id) REFERENCES payment_files(id);`);
    await runner.query(`ALTER TABLE payments ADD CONSTRAINT IF NOT EXISTS FK_payments_run FOREIGN KEY (run_id) REFERENCES payment_runs(id);`);
    await runner.query(`ALTER TABLE payments ADD CONSTRAINT IF NOT EXISTS FK_payments_mandate FOREIGN KEY (mandate_id) REFERENCES payment_mandates(id);`);
    await runner.query(`ALTER TABLE payments ADD CONSTRAINT IF NOT EXISTS FK_payments_bank_profile FOREIGN KEY (bank_profile_id) REFERENCES bank_profiles(id);`);
    await runner.query(`ALTER TABLE payment_files ADD CONSTRAINT IF NOT EXISTS FK_payment_files_run FOREIGN KEY (run_id) REFERENCES payment_runs(id);`);
    await runner.query(`ALTER TABLE payment_events ADD CONSTRAINT IF NOT EXISTS FK_payment_events_payment FOREIGN KEY (payment_id) REFERENCES payments(id);`);
    await runner.query(`ALTER TABLE payment_events ADD CONSTRAINT IF NOT EXISTS FK_payment_events_run FOREIGN KEY (run_id) REFERENCES payment_runs(id);`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS payment_events;`);
    await runner.query(`DROP TABLE IF EXISTS payment_files;`);
    await runner.query(`DROP TABLE IF EXISTS payments;`);
    await runner.query(`DROP TABLE IF EXISTS payment_runs;`);
    await runner.query(`DROP TABLE IF EXISTS bank_profiles;`);
    await runner.query(`DROP TABLE IF EXISTS payment_mandates;`);
  }
}
