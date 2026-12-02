import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Vendor Self-Service Portal: portal users, vendor invoices, PO acknowledgements, catalog update requests.
 */
export class VendorPortal20261204092000 implements MigrationInterface {
  name = 'VendorPortal20261204092000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS vendor_portal_users (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      supplier_id uuid,
      email varchar(200) NOT NULL,
      full_name varchar(120) NOT NULL,
      role varchar(40) NOT NULL DEFAULT 'vendor_user',
      status varchar(24) NOT NULL DEFAULT 'invited',
      invitation_token text NOT NULL DEFAULT '',
      invitation_expires_at timestamp,
      login_count integer NOT NULL DEFAULT 0,
      last_login_at timestamp,
      permissions text NOT NULL DEFAULT '[]',
      created_by text NOT NULL DEFAULT '',
      deactivated_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_vendor_portal_user_role" CHECK (role IN ('vendor_admin','vendor_user','vendor_viewer')),
      CONSTRAINT "CHK_vendor_portal_user_status" CHECK (status IN ('active','invited','suspended','deactivated'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_vendor_portal_user_email" ON vendor_portal_users (organization_id, email)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vendor_portal_user_org_status" ON vendor_portal_users (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vendor_portal_user_supplier" ON vendor_portal_users (supplier_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS vendor_portal_invoices (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      supplier_id uuid NOT NULL,
      invoice_number varchar(60) NOT NULL,
      status varchar(24) NOT NULL DEFAULT 'draft',
      invoice_date date,
      due_date date,
      currency varchar(20) NOT NULL DEFAULT 'INR',
      subtotal numeric(15,2) NOT NULL DEFAULT 0,
      tax_amount numeric(15,2) NOT NULL DEFAULT 0,
      grand_total numeric(15,2) NOT NULL DEFAULT 0,
      po_number varchar(60) NOT NULL DEFAULT '',
      po_id varchar(40) NOT NULL DEFAULT '',
      line_items text NOT NULL DEFAULT '[]',
      invoice_file_url text NOT NULL DEFAULT '',
      rejection_reason text NOT NULL DEFAULT '',
      approved_at timestamp,
      paid_at timestamp,
      version integer NOT NULL DEFAULT 1,
      submitted_by text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_vendor_portal_invoice_status" CHECK (status IN ('draft','submitted','under_review','approved','paid','rejected'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_vendor_portal_invoice_number" ON vendor_portal_invoices (organization_id, invoice_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vendor_portal_invoice_org_status" ON vendor_portal_invoices (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vendor_portal_invoice_supplier" ON vendor_portal_invoices (supplier_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vendor_portal_invoice_po" ON vendor_portal_invoices (po_number)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS vendor_portal_po_acks (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      supplier_id uuid NOT NULL,
      po_number varchar(60) NOT NULL,
      po_id varchar(40) NOT NULL DEFAULT '',
      status varchar(24) NOT NULL DEFAULT 'pending',
      acknowledged_date date,
      expected_delivery_date date,
      acknowledgement_notes text NOT NULL DEFAULT '',
      line_items_ack text NOT NULL DEFAULT '[]',
      acknowledged_by text NOT NULL DEFAULT '',
      acknowledged_at timestamp,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_vendor_portal_po_ack_status" CHECK (status IN ('pending','acknowledged','rejected'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_vendor_portal_po_ack" ON vendor_portal_po_acks (organization_id, po_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vendor_portal_po_ack_org_status" ON vendor_portal_po_acks (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vendor_portal_po_ack_supplier" ON vendor_portal_po_acks (supplier_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS vendor_catalog_update_requests (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      supplier_id uuid NOT NULL,
      product_name varchar(120) NOT NULL,
      sku varchar(100) NOT NULL DEFAULT '',
      hsn_code varchar(40) NOT NULL DEFAULT '',
      unit_price numeric(15,2) NOT NULL DEFAULT 0,
      unit varchar(20) NOT NULL DEFAULT 'pcs',
      description text NOT NULL DEFAULT '',
      status varchar(24) NOT NULL DEFAULT 'draft',
      attachments text NOT NULL DEFAULT '[]',
      rejection_reason text NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      submitted_by text NOT NULL DEFAULT '',
      reviewed_at timestamp,
      reviewed_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_vendor_catalog_update_status" CHECK (status IN ('draft','submitted','under_review','approved','rejected'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vendor_catalog_update_org_status" ON vendor_catalog_update_requests (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vendor_catalog_update_supplier" ON vendor_catalog_update_requests (supplier_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS vendor_catalog_update_requests');
    await runner.query('DROP TABLE IF EXISTS vendor_portal_po_acks');
    await runner.query('DROP TABLE IF EXISTS vendor_portal_invoices');
    await runner.query('DROP TABLE IF EXISTS vendor_portal_users');
  }
}
