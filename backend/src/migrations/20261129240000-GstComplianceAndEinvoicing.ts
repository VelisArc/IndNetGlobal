import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GST Tax Compliance: registration profiles, HSN/SAC master, e-invoice IRN
 * registry, e-way bill register and TDS/TCS ledger.
 */
export class GstComplianceAndEinvoicing20261129240000
  implements MigrationInterface
{
  name = 'GstComplianceAndEinvoicing20261129240000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS gst_tax_profiles (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      gstin varchar(15) NOT NULL,
      legal_name varchar(200) NOT NULL DEFAULT '',
      trade_name varchar(200) NOT NULL DEFAULT '',
      state_code varchar(2) NOT NULL DEFAULT '27',
      registration_type varchar(24) NOT NULL DEFAULT 'regular',
      address text NOT NULL DEFAULT '',
      pincode varchar(10) NOT NULL DEFAULT '',
      e_invoice_enabled boolean NOT NULL DEFAULT false,
      e_way_enabled boolean NOT NULL DEFAULT true,
      e_way_threshold numeric(12,2) NOT NULL DEFAULT 50000,
      contact_phone varchar(100) NOT NULL DEFAULT '',
      contact_email varchar(150) NOT NULL DEFAULT '',
      verified_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_gst_profile_state" CHECK (state_code ~ '^[0-9]{2}$'),
      CONSTRAINT "CHK_gst_profile_type" CHECK (registration_type IN ('regular','composition','sez','un','deemed'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_gst_tax_profile_org" ON gst_tax_profiles (organization_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS gst_hsn_master (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      code varchar(12) NOT NULL,
      type varchar(10) NOT NULL DEFAULT 'hsn',
      description varchar(300) NOT NULL,
      default_gst_rate numeric(5,2) NOT NULL DEFAULT 18,
      default_cess_rate numeric(5,2) NOT NULL DEFAULT 0,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_gst_hsn_type" CHECK (type IN ('hsn','sac')),
      CONSTRAINT "CHK_gst_hsn_rate" CHECK (default_gst_rate >= 0 AND default_gst_rate <= 28),
      CONSTRAINT "CHK_gst_hsn_cess" CHECK (default_cess_rate >= 0 AND default_cess_rate <= 60)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_gst_hsn_code" ON gst_hsn_master (code)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS gst_einvoices (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      invoice_id uuid,
      invoice_number varchar(60) NOT NULL,
      invoice_date date NOT NULL,
      irn varchar(64) NOT NULL,
      status varchar(24) NOT NULL DEFAULT 'generated',
      ack_no varchar(20) NOT NULL DEFAULT '',
      ack_date timestamp,
      total_taxable_value numeric(15,2) NOT NULL DEFAULT 0,
      total_invoice_value numeric(15,2) NOT NULL DEFAULT 0,
      signed_qr varchar(4000) NOT NULL DEFAULT '',
      payload_json text NOT NULL DEFAULT '',
      cancel_reason text NOT NULL DEFAULT '',
      cancelled_at timestamp,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_gst_einvoice_status" CHECK (status IN ('generated','cancelled','error'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_gst_einvoice_invoice" ON gst_einvoices (organization_id, invoice_id)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_gst_einvoice_irn" ON gst_einvoices (organization_id, irn)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_gst_einvoice_org_status" ON gst_einvoices (organization_id, status, created_at DESC)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS gst_eway_bills (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      invoice_id uuid,
      e_invoice_id uuid,
      invoice_number varchar(60) NOT NULL,
      ewb_number varchar(20) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'active',
      supply_type varchar(15) NOT NULL DEFAULT 'outward',
      transport_mode varchar(15) NOT NULL DEFAULT 'road',
      document_number varchar(20) NOT NULL DEFAULT '',
      document_date date NOT NULL,
      vehicle_number varchar(20) NOT NULL DEFAULT '',
      transporter_name varchar(200) NOT NULL DEFAULT '',
      transporter_gstin varchar(15) NOT NULL DEFAULT '',
      from_pincode varchar(15) NOT NULL DEFAULT '',
      to_pincode varchar(15) NOT NULL DEFAULT '',
      distance_km integer NOT NULL DEFAULT 0,
      valid_upto date NOT NULL,
      extension_days integer NOT NULL DEFAULT 0,
      total_invoice_value numeric(15,2) NOT NULL DEFAULT 0,
      cancel_reason_extend_note varchar(600) NOT NULL DEFAULT '',
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_gst_eway_status" CHECK (status IN ('active','cancelled','extended')),
      CONSTRAINT "CHK_gst_eway_distance" CHECK (distance_km >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_gst_eway_invoice" ON gst_eway_bills (organization_id, invoice_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_gst_eway_org_status" ON gst_eway_bills (organization_id, status, valid_upto)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS gst_tds_tcs_entries (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      section varchar(24) NOT NULL,
      kind varchar(10) NOT NULL,
      entry_date date NOT NULL,
      party_name varchar(200) NOT NULL,
      party_gstin varchar(15) NOT NULL DEFAULT '',
      taxable_value numeric(15,2) NOT NULL DEFAULT 0,
      rate_percent numeric(5,2) NOT NULL DEFAULT 0,
      amount numeric(15,2) NOT NULL DEFAULT 0,
      invoice_reference varchar(200) NOT NULL DEFAULT '',
      notes text NOT NULL DEFAULT '',
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_gst_tds_tcs_kind" CHECK (kind IN ('tds','tcs')),
      CONSTRAINT "CHK_gst_tds_tcs_amount" CHECK (amount > 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_gst_tds_tcs_org" ON gst_tds_tcs_entries (organization_id, entry_date DESC)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS gst_tds_tcs_entries`);
    await runner.query(`DROP TABLE IF EXISTS gst_eway_bills`);
    await runner.query(`DROP TABLE IF EXISTS gst_einvoices`);
    await runner.query(`DROP TABLE IF EXISTS gst_hsn_master`);
    await runner.query(`DROP TABLE IF EXISTS gst_tax_profiles`);
  }
}