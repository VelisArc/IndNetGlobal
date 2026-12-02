import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Regulatory Obligations & Document Vault.
 */
export class RegulatoryCompliance20261130180000 implements MigrationInterface {
  name = 'RegulatoryCompliance20261130180000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS regulatory_obligations (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      obligation_number varchar(80) NOT NULL,
      title varchar(250) NOT NULL,
      category varchar(40) NOT NULL DEFAULT 'other',
      authority varchar(120) NOT NULL DEFAULT '',
      frequency varchar(40) NOT NULL DEFAULT 'yearly',
      status varchar(40) NOT NULL DEFAULT 'upcoming',
      reference_number varchar(160) NOT NULL DEFAULT '',
      period_start date,
      period_end date,
      due_date date,
      amount numeric(15,2) NOT NULL DEFAULT 0,
      penalty_amount numeric(15,2) NOT NULL DEFAULT 0,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      owner_id uuid,
      owner_name varchar(200) NOT NULL DEFAULT '',
      evidence_document_ids text NOT NULL DEFAULT '[]',
      notes text NOT NULL DEFAULT '',
      reminder_days integer NOT NULL DEFAULT 7,
      reminded_at timestamp,
      filed_at timestamp,
      filed_by uuid,
      filed_by_name varchar(200) NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_regulatory_obligation_category" CHECK (category IN ('gst','income_tax','tds','roc','labour','environmental','industry_license','insurance','contract','safety','data_protection','internal','other')),
      CONSTRAINT "CHK_regulatory_obligation_frequency" CHECK (frequency IN ('one_time','monthly','quarterly','half_yearly','yearly','event_based')),
      CONSTRAINT "CHK_regulatory_obligation_status" CHECK (status IN ('upcoming','in_progress','filed','overdue','waived')),
      CONSTRAINT "CHK_regulatory_obligation_amounts" CHECK (amount >= 0 AND penalty_amount >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_regulatory_obligation_number" ON regulatory_obligations (organization_id, obligation_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_regulatory_obligations_org_due" ON regulatory_obligations (organization_id, due_date, status)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS regulatory_documents (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      document_number varchar(80) NOT NULL,
      title varchar(250) NOT NULL,
      document_type varchar(40) NOT NULL DEFAULT 'other',
      status varchar(40) NOT NULL DEFAULT 'active',
      verification_state varchar(40) NOT NULL DEFAULT 'unverified',
      issuing_authority varchar(200) NOT NULL DEFAULT '',
      external_reference varchar(160) NOT NULL DEFAULT '',
      scope varchar(40) NOT NULL DEFAULT 'organization',
      supplier_id uuid,
      supplier_name varchar(300) NOT NULL DEFAULT '',
      issued_date date,
      effective_date date,
      expiry_date date,
      renewal_lead_days integer NOT NULL DEFAULT 30,
      file_url varchar(500) NOT NULL DEFAULT '',
      file_name varchar(300) NOT NULL DEFAULT '',
      mime_type varchar(100) NOT NULL DEFAULT '',
      file_size integer NOT NULL DEFAULT 0,
      tags text NOT NULL DEFAULT '[]',
      supersedes_document_id uuid,
      verified_by uuid,
      verified_by_name varchar(200) NOT NULL DEFAULT '',
      verified_at timestamp,
      verification_notes text NOT NULL DEFAULT '',
      reminded_at timestamp,
      notes text NOT NULL DEFAULT '',
      created_by uuid,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_regulatory_document_type" CHECK (document_type IN ('certificate','license','agreement','insurance_policy','audit_report','tax_filing','inspection_report','msds','warranty','permit','registration','other')),
      CONSTRAINT "CHK_regulatory_document_status" CHECK (status IN ('draft','active','superseded','revoked')),
      CONSTRAINT "CHK_regulatory_document_verification" CHECK (verification_state IN ('unverified','pending','verified','rejected'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_regulatory_document_number" ON regulatory_documents (organization_id, document_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_regulatory_documents_org_expiry" ON regulatory_documents (organization_id, expiry_date, status)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS regulatory_documents');
    await runner.query('DROP TABLE IF EXISTS regulatory_obligations');
  }
}