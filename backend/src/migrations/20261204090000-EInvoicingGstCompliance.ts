import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * E-Invoicing & GST Compliance: e-invoices, IRN registry, e-way bills, GSTR returns.
 */
export class EInvoicingGstCompliance20261204090000 implements MigrationInterface {
  name = 'EInvoicingGstCompliance20261204090000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS e_invoices (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      invoice_number varchar(40) NOT NULL,
      doc_type varchar(20) NOT NULL DEFAULT 'b2b_invoice',
      status varchar(24) NOT NULL DEFAULT 'draft',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      invoice_date date,
      supplier text NOT NULL DEFAULT '{}',
      buyer text NOT NULL DEFAULT '{}',
      line_items text NOT NULL DEFAULT '[]',
      subtotal numeric(15,2) NOT NULL DEFAULT 0,
      cgst_total numeric(15,2) NOT NULL DEFAULT 0,
      sgst_total numeric(15,2) NOT NULL DEFAULT 0,
      igst_total numeric(15,2) NOT NULL DEFAULT 0,
      cess_total numeric(15,2) NOT NULL DEFAULT 0,
      grand_total numeric(15,2) NOT NULL DEFAULT 0,
      supplier_gstin varchar(15),
      buyer_gstin varchar(15),
      irn varchar(64),
      irn_date timestamp,
      irn_ack_number text NOT NULL DEFAULT '',
      irn_error_message text NOT NULL DEFAULT '',
      qr_code text NOT NULL DEFAULT '',
      qr_code_payload text NOT NULL DEFAULT '{}',
      eway_bill_number text NOT NULL DEFAULT '',
      eway_bill_date timestamp,
      eway_bill_error text NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_by text NOT NULL DEFAULT '',
      cancelled_at timestamp,
      cancel_reason text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_e_invoice_status" CHECK (status IN ('draft','generated','irn_pending','irn_generated','irn_failed','cancelled')),
      CONSTRAINT "CHK_e_invoice_doc_type" CHECK (doc_type IN ('b2b_invoice','export_invoice','debit_note','credit_note'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_e_invoice_number" ON e_invoices (organization_id, invoice_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_e_invoice_org_status" ON e_invoices (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_e_invoice_org_gstin" ON e_invoices (organization_id, supplier_gstin)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_e_invoice_irn" ON e_invoices (irn)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS e_invoice_irns (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      e_invoice_id uuid NOT NULL REFERENCES e_invoices(id) ON DELETE CASCADE,
      irn_hash varchar(64) NOT NULL,
      irn varchar(64),
      status varchar(24) NOT NULL DEFAULT 'pending',
      ack_number text NOT NULL DEFAULT '',
      ack_date text NOT NULL DEFAULT '',
      error_code text NOT NULL DEFAULT '',
      error_message text NOT NULL DEFAULT '',
      response_payload text NOT NULL DEFAULT '{}',
      qr_code text NOT NULL DEFAULT '',
      qr_code_payload text NOT NULL DEFAULT '{}',
      generated_at timestamp,
      retry_count integer NOT NULL DEFAULT 0,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_e_invoice_irn_status" CHECK (status IN ('pending','success','failed'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_e_invoice_irn_hash" ON e_invoice_irns (organization_id, irn_hash)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_e_invoice_irn_org_status" ON e_invoice_irns (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_e_invoice_irn_invoice" ON e_invoice_irns (e_invoice_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS e_way_bills (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      e_invoice_id uuid NOT NULL REFERENCES e_invoices(id) ON DELETE CASCADE,
      eway_bill_number varchar(40) NOT NULL,
      status varchar(24) NOT NULL DEFAULT 'draft',
      mode varchar(12) NOT NULL DEFAULT 'road',
      vehicle_number varchar(20) NOT NULL DEFAULT '',
      vehicle_type varchar(40) NOT NULL DEFAULT '',
      trans_date date,
      from_address varchar(300) NOT NULL DEFAULT '',
      to_address varchar(300) NOT NULL DEFAULT '',
      place_of_supply varchar(200) NOT NULL DEFAULT '',
      distance_km numeric(15,2) NOT NULL DEFAULT 0,
      total_value numeric(15,2) NOT NULL DEFAULT 0,
      tax_amount numeric(15,2) NOT NULL DEFAULT 0,
      transporter text NOT NULL DEFAULT '{}',
      error_code text NOT NULL DEFAULT '',
      error_message text NOT NULL DEFAULT '',
      valid_till timestamp,
      cancelled_at timestamp,
      cancel_reason text NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_e_way_bill_status" CHECK (status IN ('draft','generated','cancelled','expired')),
      CONSTRAINT "CHK_e_way_bill_mode" CHECK (mode IN ('road','rail','air','ship'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_e_way_bill_number" ON e_way_bills (organization_id, eway_bill_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_e_way_bill_org_status" ON e_way_bills (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_e_way_bill_invoice" ON e_way_bills (e_invoice_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_e_way_bill_vehicle" ON e_way_bills (vehicle_number)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS gstr_returns (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      form_type varchar(20) NOT NULL,
      period varchar(20) NOT NULL,
      status varchar(24) NOT NULL DEFAULT 'draft',
      total_sales_value numeric(15,2) NOT NULL DEFAULT 0,
      total_purchase_value numeric(15,2) NOT NULL DEFAULT 0,
      total_taxable_value numeric(15,2) NOT NULL DEFAULT 0,
      total_cgst numeric(15,2) NOT NULL DEFAULT 0,
      total_sgst numeric(15,2) NOT NULL DEFAULT 0,
      total_igst numeric(15,2) NOT NULL DEFAULT 0,
      total_cess numeric(15,2) NOT NULL DEFAULT 0,
      summary text NOT NULL DEFAULT '{}',
      b2b_invoices text NOT NULL DEFAULT '[]',
      filing_ack_number text NOT NULL DEFAULT '',
      filing_error text NOT NULL DEFAULT '',
      filed_at timestamp,
      version integer NOT NULL DEFAULT 1,
      created_by text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_gstr_return_form_type" CHECK (form_type IN ('gstr_1','gstr_2b','gstr_3b','gstr_4','gstr_9')),
      CONSTRAINT "CHK_gstr_return_status" CHECK (status IN ('draft','generated','filed','accepted','rejected'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_gstr_return_period" ON gstr_returns (organization_id, form_type, period)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_gstr_return_org_status" ON gstr_returns (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_gstr_return_period" ON gstr_returns (organization_id, period, form_type)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS gstr_returns');
    await runner.query('DROP TABLE IF EXISTS e_way_bills');
    await runner.query('DROP TABLE IF EXISTS e_invoice_irns');
    await runner.query('DROP TABLE IF EXISTS e_invoices');
  }
}
