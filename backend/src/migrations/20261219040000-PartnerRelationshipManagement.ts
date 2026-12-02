import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Partner Relationship Management (PRM).
 *
 * Tables:
 *   prm_partners              - channel partner directory with tier/score
 *   prm_deal_registrations    - partner-sourced deal registrations with protection window
 *   prm_mdf_programs          - market development fund programs with budgets
 *   prm_mdf_claims            - partner MDF claims with approval/settlement lifecycle
 *   prm_partner_certifications - partner product/technical certifications with expiry
 *   prm_lead_distributions    - leads round-robin distributed to partners
 *   prm_events                - append-only entity timeline
 */
export class PartnerRelationshipManagement20261219040000 implements MigrationInterface {
  name = 'PartnerRelationshipManagement20261219040000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS prm_partners (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        partner_code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        classification VARCHAR(30) NOT NULL DEFAULT 'reseller'
          CHECK (classification IN ('reseller','distributor','system_integrator','value_added_reseller','referral_partner','consultant')),
        tier VARCHAR(20) NOT NULL DEFAULT 'bronze'
          CHECK (tier IN ('bronze','silver','gold','platinum')),
        status VARCHAR(20) NOT NULL DEFAULT 'prospect'
          CHECK (status IN ('prospect','active','suspended','terminated')),
        contact_name VARCHAR(200),
        contact_email VARCHAR(200),
        contact_phone VARCHAR(50),
        address TEXT,
        city VARCHAR(50),
        state VARCHAR(50),
        postal_code VARCHAR(20),
        country VARCHAR(50),
        website TEXT,
        notes TEXT,
        total_registered_deals INTEGER NOT NULL DEFAULT 0 CHECK (total_registered_deals >= 0),
        total_won_deals INTEGER NOT NULL DEFAULT 0 CHECK (total_won_deals >= 0),
        registered_pipeline_value NUMERIC(18,2) NOT NULL DEFAULT 0,
        won_pipeline_value NUMERIC(18,2) NOT NULL DEFAULT 0,
        score NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 100),
        certified_at TIMESTAMPTZ,
        certified BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_prm_partner_code UNIQUE (organization_id, partner_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_partner_org ON prm_partners(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_partner_status ON prm_partners(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_partner_tier ON prm_partners(organization_id, tier)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_partner_classification ON prm_partners(organization_id, classification)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS prm_deal_registrations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        partner_id UUID NOT NULL REFERENCES prm_partners(id) ON DELETE RESTRICT,
        partner_program_id UUID,
        deal_code VARCHAR(40) NOT NULL,
        deal_name VARCHAR(200) NOT NULL,
        account_name VARCHAR(200),
        contact_name VARCHAR(200),
        contact_email VARCHAR(200),
        estimated_value NUMERIC(18,2) NOT NULL DEFAULT 0,
        estimated_margin_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'registered'
          CHECK (status IN ('registered','accepted','rejected','in_pipeline','won','lost','expired')),
        registered_on DATE,
        protection_expires_on DATE,
        expected_close_on DATE,
        actual_value NUMERIC(18,2) NOT NULL DEFAULT 0,
        commission_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        commission_paid BOOLEAN NOT NULL DEFAULT FALSE,
        rejection_reason TEXT,
        closed_at TIMESTAMPTZ,
        products TEXT,
        crm_opportunity_id VARCHAR(100),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_prm_deal_code UNIQUE (organization_id, deal_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_deal_org ON prm_deal_registrations(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_deal_partner ON prm_deal_registrations(organization_id, partner_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_deal_status ON prm_deal_registrations(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_deal_protection ON prm_deal_registrations(organization_id, protection_expires_on)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS prm_mdf_programs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        program_code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        total_budget NUMERIC(18,2) NOT NULL,
        allocated_budget NUMERIC(18,2) NOT NULL DEFAULT 0,
        spent_budget NUMERIC(18,2) NOT NULL DEFAULT 0,
        starts_on DATE,
        ends_on DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','suspended','closed')),
        eligible_tiers TEXT,
        eligible_classifications TEXT,
        allowed_activities TEXT,
        max_claim_per_partner NUMERIC(18,2),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_prm_mdf_program_code UNIQUE (organization_id, program_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_mdf_program_org ON prm_mdf_programs(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_mdf_program_status ON prm_mdf_programs(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS prm_mdf_claims (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        partner_id UUID NOT NULL REFERENCES prm_partners(id) ON DELETE RESTRICT,
        program_id UUID NOT NULL REFERENCES prm_mdf_programs(id) ON DELETE RESTRICT,
        claim_code VARCHAR(40) NOT NULL,
        activity_name VARCHAR(200) NOT NULL,
        activity_description TEXT,
        activity_date DATE,
        claim_amount NUMERIC(18,2) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'submitted'
          CHECK (status IN ('submitted','under_review','approved','rejected','paid','clawed_back')),
        supporting_evidence TEXT,
        reviewed_by_user_id VARCHAR(100),
        reviewed_at TIMESTAMPTZ,
        review_notes TEXT,
        paid_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_prm_mdf_claim_code UNIQUE (organization_id, claim_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_mdf_claim_org ON prm_mdf_claims(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_mdf_claim_partner ON prm_mdf_claims(organization_id, partner_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_mdf_claim_program ON prm_mdf_claims(organization_id, program_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_mdf_claim_status ON prm_mdf_claims(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS prm_partner_certifications (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        partner_id UUID NOT NULL REFERENCES prm_partners(id) ON DELETE RESTRICT,
        certification_name VARCHAR(100) NOT NULL,
        certification_type VARCHAR(100),
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','certified','expired','revoked')),
        certified_on DATE,
        expires_on DATE,
        certificate_number VARCHAR(200),
        evidence_url TEXT,
        assessed_by_user_id VARCHAR(100),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_cert_org ON prm_partner_certifications(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_cert_partner ON prm_partner_certifications(organization_id, partner_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_cert_status ON prm_partner_certifications(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_cert_expires ON prm_partner_certifications(organization_id, expires_on)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS prm_lead_distributions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        partner_id UUID REFERENCES prm_partners(id) ON DELETE SET NULL,
        lead_code VARCHAR(40) NOT NULL,
        source VARCHAR(200) NOT NULL,
        account_name VARCHAR(200),
        contact_name VARCHAR(200),
        contact_email VARCHAR(200),
        industry VARCHAR(100),
        estimated_value NUMERIC(18,2),
        status VARCHAR(20) NOT NULL DEFAULT 'new'
          CHECK (status IN ('new','assigned','contacted','qualified','converted','rejected')),
        assigned_on DATE,
        contacted_on DATE,
        converted_on DATE,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_prm_lead_code UNIQUE (organization_id, lead_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_lead_org ON prm_lead_distributions(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_lead_partner ON prm_lead_distributions(organization_id, partner_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_lead_status ON prm_lead_distributions(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS prm_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        entity_type VARCHAR(60) NOT NULL,
        entity_id UUID NOT NULL,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_user_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_event_org ON prm_events(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_prm_event_entity ON prm_events(organization_id, entity_type, entity_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS prm_events`);
    await runner.query(`DROP TABLE IF EXISTS prm_lead_distributions`);
    await runner.query(`DROP TABLE IF EXISTS prm_partner_certifications`);
    await runner.query(`DROP TABLE IF EXISTS prm_mdf_claims`);
    await runner.query(`DROP TABLE IF EXISTS prm_mdf_programs`);
    await runner.query(`DROP TABLE IF EXISTS prm_deal_registrations`);
    await runner.query(`DROP TABLE IF EXISTS prm_partners`);
  }
}
