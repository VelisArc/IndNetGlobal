import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Marketplace Settlement & Payouts.
 *
 * Tables:
 *   settlements              - seller period settlements with control totals
 *   settlement_lines         - order-level gross/commission/net lines
 *   settlement_adjustments   - signed refunds, chargebacks, bonuses, penalties
 *   payouts                  - payout instructions from approved settlements
 *   settlement_events        - append-only settlement timeline
 */
export class Settlement20261221020000 implements MigrationInterface {
  name = 'Settlement20261221020000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS settlements (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        seller_ref VARCHAR(120) NOT NULL,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        gross_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (gross_amount >= 0),
        commission_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (commission_amount >= 0),
        adjustment_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        net_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','approved','paid','voided')),
        approved_at TIMESTAMPTZ,
        paid_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_settlement_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_settlement_org ON settlements(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_settlement_seller ON settlements(organization_id, seller_ref)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_settlement_status ON settlements(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_settlement_period ON settlements(organization_id, period)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS settlement_lines (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        settlement_id UUID NOT NULL REFERENCES settlements(id) ON DELETE CASCADE,
        line_no INTEGER NOT NULL,
        order_ref VARCHAR(120) NOT NULL,
        gross_amount NUMERIC(18,2) NOT NULL CHECK (gross_amount >= 0),
        commission_rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0,
        commission_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        net_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_settlement_line_no UNIQUE (settlement_id, line_no)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_settlement_line_org ON settlement_lines(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_settlement_line_settlement ON settlement_lines(organization_id, settlement_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS settlement_adjustments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        settlement_id UUID NOT NULL REFERENCES settlements(id) ON DELETE CASCADE,
        type VARCHAR(20) NOT NULL
          CHECK (type IN ('refund','chargeback','bonus','penalty','correction')),
        amount NUMERIC(18,2) NOT NULL CHECK (amount >= 0),
        reason VARCHAR(200) NOT NULL,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_settlement_adj_org ON settlement_adjustments(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_settlement_adj_settlement ON settlement_adjustments(organization_id, settlement_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS payouts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        settlement_id UUID NOT NULL REFERENCES settlements(id) ON DELETE CASCADE,
        seller_ref VARCHAR(120) NOT NULL,
        amount NUMERIC(18,2) NOT NULL CHECK (amount >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        method VARCHAR(20) NOT NULL DEFAULT 'bank'
          CHECK (method IN ('bank','wallet','cheque')),
        status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
          CHECK (status IN ('scheduled','processing','paid','failed')),
        reference VARCHAR(120),
        paid_at TIMESTAMPTZ,
        failure_reason VARCHAR(300),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_payout_settlement UNIQUE (settlement_id)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_payout_org ON payouts(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_payout_settlement ON payouts(organization_id, settlement_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_payout_status ON payouts(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS settlement_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        settlement_id UUID NOT NULL REFERENCES settlements(id) ON DELETE CASCADE,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_settlement_event_org ON settlement_events(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_settlement_event_settlement ON settlement_events(organization_id, settlement_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS settlement_events`);
    await runner.query(`DROP TABLE IF EXISTS payouts`);
    await runner.query(`DROP TABLE IF EXISTS settlement_adjustments`);
    await runner.query(`DROP TABLE IF EXISTS settlement_lines`);
    await runner.query(`DROP TABLE IF EXISTS settlements`);
  }
}