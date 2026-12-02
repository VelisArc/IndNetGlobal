import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * CRM & Sales Pipeline: contacts, staged deals with weighted forecast and the
 * follow-up activity ledger.
 *
 * `crm_activities` intentionally carries no database check for its parent
 * reference: exactly one of `contact_id` / `deal_id` must be provided, and that
 * invariant is enforced in `CrmService.createActivity` so the caller gets a
 * 400 with an actionable message instead of a driver-level constraint name.
 */
export class CrmSalesPipeline20261130100500 implements MigrationInterface {
  name = 'CrmSalesPipeline20261130100500';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS crm_contacts (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      contact_type varchar(20) NOT NULL DEFAULT 'person',
      name varchar(240) NOT NULL,
      company_name varchar(240) NOT NULL DEFAULT '',
      designation varchar(160) NOT NULL DEFAULT '',
      email varchar(200),
      phone varchar(40),
      source varchar(20) NOT NULL DEFAULT 'manual',
      lifecycle varchar(24) NOT NULL DEFAULT 'lead',
      tags text NOT NULL DEFAULT '[]',
      owner_user_id uuid,
      linked_organization_id uuid,
      source_inquiry_id uuid,
      notes text NOT NULL DEFAULT '',
      next_follow_up_at timestamp,
      created_by uuid,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_crm_contacts_type" CHECK (contact_type IN ('person','company')),
      CONSTRAINT "CHK_crm_contacts_source" CHECK (source IN ('manual','inquiry','rfx','referral','import')),
      CONSTRAINT "CHK_crm_contacts_lifecycle" CHECK (lifecycle IN ('lead','contacted','qualified','opportunity','customer','churned','lost'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_contacts_org_created" ON crm_contacts (organization_id, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_contacts_org_lifecycle" ON crm_contacts (organization_id, lifecycle)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_contacts_org_owner" ON crm_contacts (organization_id, owner_user_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS crm_deals (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      deal_number varchar(40) NOT NULL,
      title varchar(240) NOT NULL,
      contact_id uuid NOT NULL REFERENCES crm_contacts(id) ON DELETE CASCADE,
      supplier_name varchar(240) NOT NULL DEFAULT '',
      stage varchar(20) NOT NULL DEFAULT 'lead',
      probability integer NOT NULL DEFAULT 10,
      amount numeric(15,2) NOT NULL DEFAULT 0,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      expected_close_date date,
      actual_close_date date,
      lost_reason varchar(300),
      source_rfx_id uuid,
      owner_user_id uuid,
      notes text NOT NULL DEFAULT '',
      created_by uuid,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_crm_deals_stage" CHECK (stage IN ('lead','qualified','proposal','negotiation','won','lost')),
      CONSTRAINT "CHK_crm_deals_probability" CHECK (probability >= 0 AND probability <= 100),
      CONSTRAINT "CHK_crm_deals_amount" CHECK (amount >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_crm_deals_org_number" ON crm_deals (organization_id, deal_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_deals_org_stage" ON crm_deals (organization_id, stage)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_deals_org_contact" ON crm_deals (organization_id, contact_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS crm_activities (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      contact_id uuid REFERENCES crm_contacts(id) ON DELETE CASCADE,
      deal_id uuid REFERENCES crm_deals(id) ON DELETE CASCADE,
      type varchar(20) NOT NULL DEFAULT 'note',
      subject varchar(300) NOT NULL,
      body text NOT NULL DEFAULT '',
      status varchar(20) NOT NULL DEFAULT 'open',
      due_at timestamp,
      completed_at timestamp,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_crm_activities_type" CHECK (type IN ('note','call','email','meeting','task')),
      CONSTRAINT "CHK_crm_activities_status" CHECK (status IN ('open','completed','cancelled'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_activities_org_contact" ON crm_activities (organization_id, contact_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_activities_org_deal" ON crm_activities (organization_id, deal_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_activities_org_due" ON crm_activities (organization_id, status, due_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS crm_activities');
    await runner.query('DROP TABLE IF EXISTS crm_deals');
    await runner.query('DROP TABLE IF EXISTS crm_contacts');
  }
}