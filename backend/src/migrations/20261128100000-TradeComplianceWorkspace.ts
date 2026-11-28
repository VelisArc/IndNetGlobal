import { MigrationInterface, QueryRunner } from 'typeorm';

export class TradeComplianceWorkspace20261128100000 implements MigrationInterface {
  name = 'TradeComplianceWorkspace20261128100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS trade_origin_rules (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        product_id uuid NOT NULL,
        hs_code varchar(20) NOT NULL,
        agreement varchar(100) NOT NULL,
        rule_type varchar(50) NOT NULL,
        rule_description text,
        minimum_value_percentage numeric(5,2),
        allowed_operations jsonb,
        excluded_materials jsonb,
        documentation_requirements jsonb,
        is_active boolean NOT NULL DEFAULT true,
        effective_date date,
        expiration_date date,
        created_by_id uuid,
        created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT uq_trade_origin_rules_org_product_agreement UNIQUE (organization_id, product_id, agreement)
      );
      CREATE INDEX IF NOT EXISTS idx_trade_origin_rules_org_agreement
        ON trade_origin_rules (organization_id, agreement);

      CREATE TABLE IF NOT EXISTS trade_compliance_audits (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        audit_number varchar(40) NOT NULL,
        title varchar(255) NOT NULL,
        description text,
        audit_type varchar(50) NOT NULL,
        status varchar(30) NOT NULL DEFAULT 'planned',
        planned_start_date date NOT NULL,
        planned_end_date date,
        lead_auditor_id uuid,
        actual_start_date date,
        actual_end_date date,
        findings jsonb NOT NULL DEFAULT '[]'::jsonb,
        created_by_id uuid,
        created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT uq_trade_compliance_audits_org_number UNIQUE (organization_id, audit_number)
      );
      CREATE INDEX IF NOT EXISTS idx_trade_compliance_audits_org_status
        ON trade_compliance_audits (organization_id, status);

      CREATE TABLE IF NOT EXISTS trade_preference_claims (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        claim_number varchar(40) NOT NULL,
        trade_agreement_id uuid NOT NULL,
        product_id uuid NOT NULL,
        hs_code varchar(20),
        claimed_value numeric(18,2) NOT NULL,
        mfn_rate numeric(8,4) NOT NULL,
        preferential_rate numeric(8,4) NOT NULL,
        duty_saved numeric(18,2) NOT NULL,
        status varchar(30) NOT NULL DEFAULT 'pending',
        claim_date date NOT NULL,
        verification_date date,
        created_by_id uuid,
        created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT uq_trade_preference_claims_org_number UNIQUE (organization_id, claim_number)
      );
      CREATE INDEX IF NOT EXISTS idx_trade_preference_claims_org_status
        ON trade_preference_claims (organization_id, status);
      CREATE INDEX IF NOT EXISTS idx_trade_preference_claims_org_agreement
        ON trade_preference_claims (organization_id, trade_agreement_id);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS trade_preference_claims;
      DROP TABLE IF EXISTS trade_compliance_audits;
      DROP TABLE IF EXISTS trade_origin_rules;
    `);
  }
}
