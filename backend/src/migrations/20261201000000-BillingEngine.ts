import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Billing Engine: invoices, invoice lines, credit notes, metered usage,
 * dunning rules and payment runs.
 */
export class BillingEngine20261201000000 implements MigrationInterface {
  name = 'BillingEngine20261201000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS billing_invoices (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      invoice_number varchar(40) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'draft',
      type varchar(20) NOT NULL DEFAULT 'one_off',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      subtotal numeric(14,2) NOT NULL DEFAULT 0,
      tax_amount numeric(14,2) NOT NULL DEFAULT 0,
      total numeric(14,2) NOT NULL DEFAULT 0,
      amount_paid numeric(14,2) NOT NULL DEFAULT 0,
      amount_due numeric(14,2) NOT NULL DEFAULT 0,
      customer_name varchar(200),
      customer_email text,
      billing_address text,
      gst_number varchar(50),
      invoice_date date,
      due_date date,
      paid_at date,
      razorpay_order_id text,
      razorpay_payment_id text,
      razorpay_invoice_id text,
      line_items jsonb NOT NULL DEFAULT '[]'::jsonb,
      tax_breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
      notes text,
      terms text,
      is_void boolean NOT NULL DEFAULT false,
      is_refunded boolean NOT NULL DEFAULT false,
      voided_by uuid,
      voided_at timestamp,
      created_by uuid,
      updated_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_billing_invoice_number" ON billing_invoices (organization_id, invoice_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_billing_invoice_org_status" ON billing_invoices (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_billing_invoice_org_due" ON billing_invoices (organization_id, due_date)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS billing_invoice_lines (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      invoice_id uuid NOT NULL,
      description varchar(300) NOT NULL,
      hsn_code varchar(100),
      unit varchar(20),
      quantity numeric(14,4) NOT NULL DEFAULT 0,
      unit_price numeric(14,2) NOT NULL DEFAULT 0,
      line_total numeric(14,2) NOT NULL DEFAULT 0,
      tax_rate numeric(5,2) NOT NULL DEFAULT 0,
      tax_amount numeric(14,2) NOT NULL DEFAULT 0,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "FK_billing_line_invoice" FOREIGN KEY (invoice_id) REFERENCES billing_invoices(id) ON DELETE CASCADE
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_billing_line_invoice" ON billing_invoice_lines (invoice_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS billing_credit_notes (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      credit_note_number varchar(40) NOT NULL,
      related_invoice_id uuid,
      status varchar(20) NOT NULL DEFAULT 'issued',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      amount numeric(14,2) NOT NULL DEFAULT 0,
      amount_applied numeric(14,2) NOT NULL DEFAULT 0,
      issue_date date NOT NULL,
      reason text,
      notes text,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_billing_credit_note_number" ON billing_credit_notes (organization_id, credit_note_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_billing_credit_note_org_status" ON billing_credit_notes (organization_id, status)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS billing_meter_records (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      resource varchar(80) NOT NULL,
      quantity numeric(14,4) NOT NULL DEFAULT 0,
      dimension varchar(40),
      recorded_at timestamp NOT NULL,
      billing_period varchar(20),
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_billing_meter_org_resource" ON billing_meter_records (organization_id, resource, recorded_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_billing_meter_org_period" ON billing_meter_records (organization_id, resource, billing_period)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS billing_dunning_rules (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(100) NOT NULL,
      trigger varchar(20) NOT NULL DEFAULT 'overdue',
      days_overdue integer NOT NULL DEFAULT 0,
      action varchar(40) NOT NULL DEFAULT 'email',
      escalation_level integer NOT NULL DEFAULT 1,
      template text,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_billing_dunning_org_active" ON billing_dunning_rules (organization_id, is_active)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS billing_payment_runs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(100) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'pending',
      run_date date NOT NULL,
      total_invoices numeric(14,2) NOT NULL DEFAULT 0,
      total_amount numeric(14,2) NOT NULL DEFAULT 0,
      total_paid numeric(14,2) NOT NULL DEFAULT 0,
      notes text,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_billing_payment_run_org_status" ON billing_payment_runs (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_billing_payment_run_org_date" ON billing_payment_runs (organization_id, run_date)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS billing_payment_runs');
    await runner.query('DROP TABLE IF EXISTS billing_dunning_rules');
    await runner.query('DROP TABLE IF EXISTS billing_meter_records');
    await runner.query('DROP TABLE IF EXISTS billing_credit_notes');
    await runner.query('DROP TABLE IF EXISTS billing_invoice_lines');
    await runner.query('DROP TABLE IF EXISTS billing_invoices');
  }
}
