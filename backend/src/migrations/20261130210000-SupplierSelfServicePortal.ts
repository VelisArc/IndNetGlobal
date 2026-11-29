import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Supplier self-service portal — scoped token invites, supplier-submitted
 * advance shipping notices, invoice references, messages and the access ledger.
 */
export class SupplierSelfServicePortal20261130210000 implements MigrationInterface {
  name = 'SupplierSelfServicePortal20261130210000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS portal_invites (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      token varchar(80) NOT NULL,
      supplier_name varchar(200) NOT NULL,
      supplier_id varchar(100),
      contact_email varchar(180) NOT NULL DEFAULT '',
      label varchar(200) NOT NULL DEFAULT '',
      permissions text NOT NULL DEFAULT '["view_purchase_orders","acknowledge_purchase_orders","messages"]',
      status varchar(16) NOT NULL DEFAULT 'active',
      expires_at timestamp,
      access_count integer NOT NULL DEFAULT 0,
      last_accessed_at timestamp,
      created_by uuid,
      created_by_name varchar(200) NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_portal_invite_status" CHECK (status IN ('active','revoked'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_portal_invite_token" ON portal_invites (token)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_portal_invites_org" ON portal_invites (organization_id, status, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS portal_access_logs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      invite_id uuid NOT NULL REFERENCES portal_invites(id) ON DELETE CASCADE,
      action varchar(80) NOT NULL,
      resource_type varchar(40) NOT NULL DEFAULT '',
      resource_id varchar(80) NOT NULL DEFAULT '',
      actor_label varchar(180) NOT NULL DEFAULT '',
      ip_address varchar(80) NOT NULL DEFAULT '',
      user_agent varchar(300) NOT NULL DEFAULT '',
      detail text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_portal_logs_invite" ON portal_access_logs (organization_id, invite_id, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS portal_asns (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      invite_id uuid NOT NULL REFERENCES portal_invites(id) ON DELETE CASCADE,
      supplier_name varchar(200) NOT NULL DEFAULT '',
      purchase_order_id uuid,
      po_number varchar(100) NOT NULL DEFAULT '',
      carrier_name varchar(200) NOT NULL DEFAULT '',
      tracking_number varchar(120) NOT NULL DEFAULT '',
      expected_dispatch_date date,
      expected_delivery_date date,
      line_items text NOT NULL DEFAULT '[]',
      notes text NOT NULL DEFAULT '',
      status varchar(16) NOT NULL DEFAULT 'submitted',
      submitted_by varchar(180) NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_portal_asn_status" CHECK (status IN ('submitted','confirmed','cancelled'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_portal_asns_org" ON portal_asns (organization_id, invite_id, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS portal_invoice_submissions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      invite_id uuid NOT NULL REFERENCES portal_invites(id) ON DELETE CASCADE,
      supplier_name varchar(200) NOT NULL DEFAULT '',
      invoice_number varchar(120) NOT NULL,
      purchase_order_id uuid,
      po_number varchar(100) NOT NULL DEFAULT '',
      amount numeric(15,2) NOT NULL DEFAULT 0,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      invoice_date date,
      notes text NOT NULL DEFAULT '',
      status varchar(16) NOT NULL DEFAULT 'submitted',
      review_notes text NOT NULL DEFAULT '',
      submitted_by varchar(180) NOT NULL DEFAULT '',
      reviewed_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_portal_invoice_submission_status" CHECK (status IN ('submitted','accepted','rejected'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_portal_inv_subs_org" ON portal_invoice_submissions (organization_id, invite_id, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS portal_messages (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      invite_id uuid NOT NULL REFERENCES portal_invites(id) ON DELETE CASCADE,
      direction varchar(16) NOT NULL,
      subject varchar(300) NOT NULL,
      body text NOT NULL DEFAULT '',
      read_by_buyer boolean NOT NULL DEFAULT false,
      read_by_supplier boolean NOT NULL DEFAULT false,
      author varchar(180) NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_portal_messages_org" ON portal_messages (organization_id, invite_id, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS portal_messages');
    await runner.query('DROP TABLE IF EXISTS portal_invoice_submissions');
    await runner.query('DROP TABLE IF EXISTS portal_asns');
    await runner.query('DROP TABLE IF EXISTS portal_access_logs');
    await runner.query('DROP TABLE IF EXISTS portal_invites');
  }
}