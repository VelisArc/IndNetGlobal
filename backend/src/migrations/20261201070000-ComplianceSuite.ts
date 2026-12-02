import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Compliance Suite: GDPR consents, data subject requests, retention policies, compliance audit logs.
 */
export class ComplianceSuite20261201070000 implements MigrationInterface {
  name = 'ComplianceSuite20261201070000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS gdpr_consents (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      user_id uuid NOT NULL,
      consent_type varchar(80) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'pending',
      purpose text NOT NULL,
      legal_basis text,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      granted_at timestamp,
      withdrawn_at timestamp,
      expires_at timestamp,
      ip_address text,
      user_agent text,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_gdpr_consent_org_user" ON gdpr_consents (organization_id, user_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_gdpr_consent_org_type" ON gdpr_consents (organization_id, consent_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_gdpr_consent_org_status" ON gdpr_consents (organization_id, status)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS data_subject_requests (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      user_id uuid NOT NULL,
      request_type varchar(40) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'pending',
      description text,
      data_collected jsonb NOT NULL DEFAULT '{}'::jsonb,
      systems_checked jsonb NOT NULL DEFAULT '[]'::jsonb,
      due_at timestamp,
      completed_at timestamp,
      rejection_reason text,
      handled_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_dsr_org_status" ON data_subject_requests (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_dsr_org_type" ON data_subject_requests (organization_id, request_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_dsr_org_created" ON data_subject_requests (organization_id, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS data_retention_policies (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(100) NOT NULL,
      data_category varchar(80) NOT NULL,
      retention_days integer NOT NULL,
      status varchar(40) NOT NULL DEFAULT 'active',
      description text,
      auto_delete boolean NOT NULL DEFAULT false,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_retention_org_status" ON data_retention_policies (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_retention_org_category" ON data_retention_policies (organization_id, data_category)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS compliance_audit_logs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      user_id uuid,
      event_type varchar(80) NOT NULL,
      description text NOT NULL,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      ip_address text,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_compliance_audit_org_type" ON compliance_audit_logs (organization_id, event_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_compliance_audit_org_created" ON compliance_audit_logs (organization_id, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS compliance_audit_logs');
    await runner.query('DROP TABLE IF EXISTS data_retention_policies');
    await runner.query('DROP TABLE IF EXISTS data_subject_requests');
    await runner.query('DROP TABLE IF EXISTS gdpr_consents');
  }
}
