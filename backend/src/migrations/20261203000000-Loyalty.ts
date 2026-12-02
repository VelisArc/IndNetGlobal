import { MigrationInterface, QueryRunner } from 'typeorm';

export class Loyalty20261203000000 implements MigrationInterface {
  name = 'Loyalty20261203000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS loyalty_tiers (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        name VARCHAR(100) NOT NULL,
        level VARCHAR(20) NOT NULL,
        description TEXT NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
        min_points INT NOT NULL DEFAULT 0,
        points_multiplier DECIMAL(4,2) NOT NULL DEFAULT 1,
        point_value_minor_units INT NOT NULL DEFAULT 0,
        benefits JSONB NOT NULL DEFAULT '[]',
        rules JSONB NOT NULL DEFAULT '{}',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_loyalty_tier_org_level ON loyalty_tiers(organization_id, level)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_loyalty_tier_org_status ON loyalty_tiers(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS loyalty_accounts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        customer_id VARCHAR(200) NOT NULL,
        customer_email VARCHAR(200),
        customer_profile JSONB NOT NULL DEFAULT '{}',
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','closed')),
        lifetime_points_earned INT NOT NULL DEFAULT 0,
        lifetime_points_spent INT NOT NULL DEFAULT 0,
        current_balance INT NOT NULL DEFAULT 0,
        pending_balance INT NOT NULL DEFAULT 0,
        tier_expires_at DATE,
        tier_qualification JSONB NOT NULL DEFAULT '{}',
        current_tier_id VARCHAR(100),
        preferences JSONB NOT NULL DEFAULT '{}',
        source VARCHAR(50),
        version INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_loyalty_account_org_customer ON loyalty_accounts(organization_id, customer_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_loyalty_account_org_tier ON loyalty_accounts(organization_id, current_tier_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS loyalty_transactions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        loyalty_account_id UUID NOT NULL REFERENCES loyalty_accounts(id) ON DELETE CASCADE,
        type VARCHAR(20) NOT NULL CHECK (type IN ('earn','spend','expire','adjust','refund')),
        status VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('pending','completed','reversed','failed')),
        points INT NOT NULL,
        balance_before INT NOT NULL DEFAULT 0,
        balance_after INT NOT NULL DEFAULT 0,
        reference_type VARCHAR(100),
        reference_id VARCHAR(100),
        metadata JSONB NOT NULL DEFAULT '{}',
        description VARCHAR(500),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_loyalty_txn_account ON loyalty_transactions(loyalty_account_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_loyalty_txn_org_status ON loyalty_transactions(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_loyalty_txn_ref ON loyalty_transactions(reference_type, reference_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS loyalty_rewards (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT NOT NULL,
        reward_type VARCHAR(50) NOT NULL DEFAULT 'discount',
        points_cost INT NOT NULL DEFAULT 0 CHECK (points_cost >= 0),
        currency VARCHAR(10),
        cash_value_minor_units DECIMAL(14,2),
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived','out_of_stock')),
        stock_limit INT NOT NULL DEFAULT 0,
        stock_remaining INT NOT NULL DEFAULT 0,
        sku VARCHAR(100),
        image_url VARCHAR(500),
        terms_url VARCHAR(1000),
        valid_from DATE,
        valid_until DATE,
        redemption_rules JSONB NOT NULL DEFAULT '{}',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_loyalty_reward_org_status ON loyalty_rewards(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_loyalty_reward_org_type ON loyalty_rewards(organization_id, reward_type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS loyalty_redemptions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        loyalty_account_id UUID NOT NULL REFERENCES loyalty_accounts(id) ON DELETE CASCADE,
        reward_id UUID NOT NULL REFERENCES loyalty_rewards(id) ON DELETE CASCADE,
        points_spent INT NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','fulfilled','cancelled','failed')),
        reference_type VARCHAR(100),
        reference_id VARCHAR(100),
        fulfillment JSONB NOT NULL DEFAULT '{}',
        notes VARCHAR(500),
        created_by UUID,
        transaction_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_loyalty_redemption_account ON loyalty_redemptions(loyalty_account_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_loyalty_redemption_org_status ON loyalty_redemptions(organization_id, status)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_loyalty_redemption_reward_txn ON loyalty_redemptions(reward_id, transaction_id) WHERE transaction_id IS NOT NULL`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS loyalty_redemptions`);
    await runner.query(`DROP TABLE IF EXISTS loyalty_rewards`);
    await runner.query(`DROP TABLE IF EXISTS loyalty_transactions`);
    await runner.query(`DROP TABLE IF EXISTS loyalty_accounts`);
    await runner.query(`DROP TABLE IF EXISTS loyalty_tiers`);
  }
}
