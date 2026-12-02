import { MigrationInterface, QueryRunner } from 'typeorm';

export class ChannelPartner20261220000000 implements MigrationInterface {
  name = 'ChannelPartner20261220000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS channel_partners (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        partner_code VARCHAR(32) NOT NULL UNIQUE,
        name VARCHAR(200) NOT NULL,
        legal_name VARCHAR(200),
        classification VARCHAR(40) NOT NULL CHECK (classification IN ('reseller','distributor','system_integrator','referral_partner','consultant','affiliate','oem')),
        tier VARCHAR(20) NOT NULL DEFAULT 'bronze' CHECK (tier IN ('bronze','silver','gold','platinum','diamond')),
        status VARCHAR(20) NOT NULL DEFAULT 'prospect' CHECK (status IN ('prospect','active','suspended','terminated','onboarding')),
        contact_name VARCHAR(200),
        contact_email VARCHAR(200),
        contact_phone VARCHAR(50),
        address TEXT,
        city VARCHAR(100),
        state VARCHAR(100),
        postal_code VARCHAR(20),
        country_code VARCHAR(10),
        tax_id VARCHAR(50),
        website_url VARCHAR(500),
        description TEXT,
        lifetime_revenue NUMERIC(12,2) NOT NULL DEFAULT 0,
        lifetime_commission NUMERIC(12,2) NOT NULL DEFAULT 0,
        commission_rate NUMERIC(5,4) NOT NULL DEFAULT 0,
        joined_at DATE,
        tier_review_at DATE,
        metadata TEXT DEFAULT '{}',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_channel_partners_org ON channel_partners(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_channel_partners_org_status ON channel_partners(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_channel_partners_org_tier ON channel_partners(organization_id, tier)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS partner_programs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        description VARCHAR(500),
        tier VARCHAR(20) NOT NULL CHECK (tier IN ('bronze','silver','gold','platinum','diamond')),
        commission_rate NUMERIC(5,4) NOT NULL,
        min_annual_revenue NUMERIC(14,2) NOT NULL DEFAULT 0,
        min_deal_count INTEGER NOT NULL DEFAULT 0,
        discount_allowed NUMERIC(5,4) NOT NULL DEFAULT 0,
        benefits TEXT DEFAULT '{}',
        requirements TEXT DEFAULT '{}',
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','archived')),
        effective_from DATE NOT NULL,
        effective_to DATE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_partner_programs_org ON partner_programs(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_partner_programs_org_tier ON partner_programs(organization_id, tier)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS deal_registrations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        deal_number VARCHAR(32) NOT NULL UNIQUE,
        deal_name VARCHAR(200) NOT NULL,
        partner_id UUID NOT NULL,
        partner_program_id UUID,
        customer_name VARCHAR(200) NOT NULL,
        customer_contact VARCHAR(200),
        customer_email VARCHAR(200),
        opportunity_description TEXT,
        estimated_value NUMERIC(14,2) NOT NULL DEFAULT 0,
        currency VARCHAR(3) NOT NULL DEFAULT 'USD',
        status VARCHAR(20) NOT NULL DEFAULT 'registered' CHECK (status IN ('registered','validated','accepted','rejected','expired','closed_won','closed_lost')),
        registration_date DATE NOT NULL,
        protection_expiry DATE,
        actual_value NUMERIC(14,2) NOT NULL DEFAULT 0,
        commission_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        commission_paid BOOLEAN NOT NULL DEFAULT false,
        rejection_reason TEXT,
        closed_at TIMESTAMPTZ,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_deal_registrations_org ON deal_registrations(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_deal_registrations_org_partner ON deal_registrations(organization_id, partner_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_deal_registrations_org_status ON deal_registrations(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS partner_commissions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        commission_number VARCHAR(32) NOT NULL UNIQUE,
        partner_id UUID NOT NULL,
        deal_registration_id UUID,
        type VARCHAR(30) NOT NULL CHECK (type IN ('deal_registration','referral','resale','volume_bonus','renewal')),
        base_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        commission_rate NUMERIC(5,4) NOT NULL DEFAULT 0,
        commission_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        currency VARCHAR(3) NOT NULL DEFAULT 'USD',
        status VARCHAR(20) NOT NULL DEFAULT 'accrued' CHECK (status IN ('accrued','approved','paid','reversed','voided')),
        earned_date DATE NOT NULL,
        paid_date TIMESTAMPTZ,
        payment_reference VARCHAR(200),
        reversal_reason TEXT,
        notes TEXT,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_partner_commissions_org ON partner_commissions(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_partner_commissions_org_partner ON partner_commissions(organization_id, partner_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_partner_commissions_org_status ON partner_commissions(organization_id, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS partner_commissions`);
    await runner.query(`DROP TABLE IF EXISTS deal_registrations`);
    await runner.query(`DROP TABLE IF EXISTS partner_programs`);
    await runner.query(`DROP TABLE IF EXISTS channel_partners`);
  }
}
