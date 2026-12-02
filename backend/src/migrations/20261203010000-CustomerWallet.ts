import { MigrationInterface, QueryRunner } from 'typeorm';

export class CustomerWallet20261203010000 implements MigrationInterface {
  name = 'CustomerWallet20261203010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS customer_wallets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        customer_id VARCHAR(200) NOT NULL,
        customer_email VARCHAR(200),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','closed')),
        balance_minor_units DECIMAL(14,2) NOT NULL DEFAULT 0,
        pending_minor_units DECIMAL(14,2) NOT NULL DEFAULT 0,
        lifetime_credited_minor_units DECIMAL(14,2) NOT NULL DEFAULT 0,
        lifetime_debited_minor_units DECIMAL(14,2) NOT NULL DEFAULT 0,
        metadata JSONB NOT NULL DEFAULT '{}',
        version INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_customer_wallet_org_customer ON customer_wallets(organization_id, customer_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_customer_wallet_org_status ON customer_wallets(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wallet_transactions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        customer_wallet_id UUID NOT NULL REFERENCES customer_wallets(id) ON DELETE CASCADE,
        type VARCHAR(20) NOT NULL CHECK (type IN ('credit','debit','refund','adjust','expire')),
        status VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('pending','completed','reversed','failed')),
        amount_minor_units DECIMAL(14,2) NOT NULL,
        balance_before_minor_units DECIMAL(14,2) NOT NULL DEFAULT 0,
        balance_after_minor_units DECIMAL(14,2) NOT NULL DEFAULT 0,
        reference_type VARCHAR(100),
        reference_id VARCHAR(100),
        metadata JSONB NOT NULL DEFAULT '{}',
        description VARCHAR(500),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_wallet_txn_wallet ON wallet_transactions(customer_wallet_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_wallet_txn_org_status ON wallet_transactions(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_wallet_txn_ref ON wallet_transactions(reference_type, reference_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS wallet_transactions`);
    await runner.query(`DROP TABLE IF EXISTS customer_wallets`);
  }
}
