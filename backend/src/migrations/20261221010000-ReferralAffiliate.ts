import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Referral & Affiliate Program Management.
 *
 * Tables:
 *   referral_programs - governed programmes with a reward policy
 *   referrals         - attribution window and reward lifecycle per referral
 *   referral_events   - append-only entity timeline
 */
export class ReferralAffiliate20261221010000 implements MigrationInterface {
  name = 'ReferralAffiliate20261221010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS referral_programs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        type VARCHAR(20) NOT NULL DEFAULT 'referral'
          CHECK (type IN ('referral','affiliate')),
        reward_type VARCHAR(20) NOT NULL DEFAULT 'credit'
          CHECK (reward_type IN ('credit','cash','gift_card','percentage')),
        reward_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (reward_amount >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        min_qualifying_amount NUMERIC(12,2) NOT NULL DEFAULT 0
          CHECK (min_qualifying_amount >= 0),
        attribution_days INTEGER NOT NULL DEFAULT 30 CHECK (attribution_days >= 0),
        block_self_referral BOOLEAN NOT NULL DEFAULT TRUE,
        max_rewards INTEGER NOT NULL DEFAULT 0 CHECK (max_rewards >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','paused','closed')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_referral_program_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_referral_program_org ON referral_programs(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_referral_program_status ON referral_programs(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS referrals (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        program_id UUID NOT NULL REFERENCES referral_programs(id) ON DELETE RESTRICT,
        code VARCHAR(64) NOT NULL,
        referrer_ref VARCHAR(100) NOT NULL,
        referrer_name VARCHAR(200),
        referred_ref VARCHAR(100),
        referred_name VARCHAR(200),
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','qualified','rewarded','rejected','expired')),
        qualifying_order_ref VARCHAR(120),
        qualifying_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (qualifying_amount >= 0),
        reward_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (reward_amount >= 0),
        rewarded_at TIMESTAMPTZ,
        expires_at TIMESTAMPTZ,
        rejected_reason TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_referral_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_referral_org ON referrals(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_referral_program ON referrals(organization_id, program_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_referral_status ON referrals(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_referral_referrer ON referrals(organization_id, referrer_ref)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS referral_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        entity_type VARCHAR(60) NOT NULL,
        entity_id UUID NOT NULL,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_referral_event_org ON referral_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_referral_event_entity ON referral_events(organization_id, entity_type, entity_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS referral_events`);
    await runner.query(`DROP TABLE IF EXISTS referrals`);
    await runner.query(`DROP TABLE IF EXISTS referral_programs`);
  }
}