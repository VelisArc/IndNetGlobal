import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Gift Card & Voucher Management.
 *
 * Tables:
 *   gift_card_programs     - governed stored-value programmes
 *   gift_cards             - issued instruments with a balance and unique code
 *   gift_card_transactions - append-only stored-value ledger
 */
export class GiftCardManagement20261221000000 implements MigrationInterface {
  name = 'GiftCardManagement20261221000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS gift_card_programs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        type VARCHAR(20) NOT NULL DEFAULT 'gift_card'
          CHECK (type IN ('gift_card','voucher')),
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        default_denomination NUMERIC(12,2) NOT NULL DEFAULT 0
          CHECK (default_denomination >= 0),
        expiry_months INTEGER NOT NULL DEFAULT 24 CHECK (expiry_months >= 0),
        allow_partial BOOLEAN NOT NULL DEFAULT TRUE,
        allow_topup BOOLEAN NOT NULL DEFAULT FALSE,
        max_per_customer INTEGER NOT NULL DEFAULT 0 CHECK (max_per_customer >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','suspended','closed')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_gift_card_program_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_gift_program_org ON gift_card_programs(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_gift_program_status ON gift_card_programs(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS gift_cards (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        program_id UUID NOT NULL REFERENCES gift_card_programs(id) ON DELETE RESTRICT,
        code VARCHAR(64) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'issued'
          CHECK (status IN ('issued','active','redeemed','expired','void','frozen')),
        balance NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
        denomination NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (denomination >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        issued_to VARCHAR(100),
        issued_to_name VARCHAR(200),
        expires_at TIMESTAMPTZ,
        activated_at TIMESTAMPTZ,
        redeemed_at TIMESTAMPTZ,
        voided_at TIMESTAMPTZ,
        void_reason TEXT,
        version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_gift_card_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_gift_card_org ON gift_cards(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_gift_card_program ON gift_cards(organization_id, program_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_gift_card_status ON gift_cards(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_gift_card_issued_to ON gift_cards(organization_id, issued_to)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS gift_card_transactions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        gift_card_id UUID NOT NULL REFERENCES gift_cards(id) ON DELETE CASCADE,
        type VARCHAR(20) NOT NULL
          CHECK (type IN ('issue','activate','redeem','topup','freeze','unfreeze','void','expire')),
        amount NUMERIC(12,2) NOT NULL DEFAULT 0,
        balance_after NUMERIC(12,2) NOT NULL DEFAULT 0,
        reference VARCHAR(120),
        actor_id VARCHAR(100),
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_gift_tx_org ON gift_card_transactions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_gift_tx_card ON gift_card_transactions(organization_id, gift_card_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_gift_tx_created ON gift_card_transactions(organization_id, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS gift_card_transactions`);
    await runner.query(`DROP TABLE IF EXISTS gift_cards`);
    await runner.query(`DROP TABLE IF EXISTS gift_card_programs`);
  }
}