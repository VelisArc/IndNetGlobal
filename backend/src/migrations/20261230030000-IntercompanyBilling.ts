import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Intercompany billing: transfer-pricing agreements, per-SKU price rules,
 * mirrored transactions between legal entities, period settlements,
 * consolidation eliminations and the append-only event log. Additive only;
 * SQLite builds its schema from the entities.
 */
export class IntercompanyBilling20261230030000 implements MigrationInterface {
  name = 'IntercompanyBilling20261230030000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ic_agreements (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        code varchar(40) NOT NULL,
        name varchar(200) NOT NULL,
        seller_entity varchar(120) NOT NULL,
        buyer_entity varchar(120) NOT NULL,
        pricing_method varchar(20) NOT NULL DEFAULT 'cost_plus'
          CHECK (pricing_method IN ('cost_plus','market_based','negotiated','resale_minus')),
        markup_pct numeric(8,2) NOT NULL DEFAULT 0
          CHECK (markup_pct >= 0 AND markup_pct <= 500),
        currency varchar(8) NOT NULL DEFAULT 'INR',
        tax_pct numeric(8,2) NOT NULL DEFAULT 0
          CHECK (tax_pct >= 0 AND tax_pct <= 100),
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','suspended','terminated')),
        effective_from date,
        effective_to date,
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_ic_agreement_effectivity CHECK (effective_to IS NULL OR effective_from IS NULL OR effective_to >= effective_from)
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_ic_agreement_code ON ic_agreements (organization_id, code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ic_agreement_org_status ON ic_agreements (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ic_price_rules (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        agreement_id uuid NOT NULL,
        sku varchar(80) NOT NULL,
        description varchar(240) NOT NULL DEFAULT '',
        standard_cost numeric(16,2) NOT NULL DEFAULT 0 CHECK (standard_cost >= 0),
        list_price numeric(16,2) NOT NULL DEFAULT 0 CHECK (list_price >= 0),
        floor_price numeric(16,2) NOT NULL DEFAULT 0 CHECK (floor_price >= 0),
        currency varchar(8) NOT NULL DEFAULT 'INR',
        active boolean NOT NULL DEFAULT true,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_ic_price_rule_order CHECK (floor_price <= list_price)
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_ic_price_rule_sku ON ic_price_rules (organization_id, agreement_id, sku)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ic_price_rule_agreement ON ic_price_rules (organization_id, agreement_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ic_transactions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        transaction_number varchar(40) NOT NULL,
        agreement_id uuid NOT NULL,
        price_rule_id uuid,
        seller_entity varchar(120) NOT NULL,
        buyer_entity varchar(120) NOT NULL,
        sku varchar(80) NOT NULL,
        description varchar(240) NOT NULL DEFAULT '',
        quantity numeric(14,3) NOT NULL CHECK (quantity > 0),
        unit varchar(40) NOT NULL DEFAULT 'EA',
        cost_amount numeric(16,2) NOT NULL DEFAULT 0 CHECK (cost_amount >= 0),
        transfer_price numeric(16,2) NOT NULL DEFAULT 0 CHECK (transfer_price >= 0),
        tax_amount numeric(16,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
        total_amount numeric(16,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
        currency varchar(8) NOT NULL DEFAULT 'INR',
        pricing_method varchar(20) NOT NULL DEFAULT 'cost_plus'
          CHECK (pricing_method IN ('cost_plus','market_based','negotiated','resale_minus')),
        markup_pct numeric(8,2) NOT NULL DEFAULT 0 CHECK (markup_pct >= 0),
        margin_amount numeric(16,2) NOT NULL DEFAULT 0,
        transaction_date date NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','confirmed','settled','eliminated','disputed','cancelled')),
        settlement_id uuid,
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_ic_transaction_number ON ic_transactions (organization_id, transaction_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ic_transaction_org_status ON ic_transactions (organization_id, status, transaction_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ic_transaction_agreement ON ic_transactions (organization_id, agreement_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ic_transaction_settlement ON ic_transactions (organization_id, settlement_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ic_settlements (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        settlement_number varchar(40) NOT NULL,
        agreement_id uuid,
        period varchar(7) NOT NULL,
        period_start date NOT NULL,
        period_end date NOT NULL,
        seller_entity varchar(120) NOT NULL DEFAULT '',
        buyer_entity varchar(120) NOT NULL DEFAULT '',
        currency varchar(8) NOT NULL DEFAULT 'INR',
        transaction_count integer NOT NULL DEFAULT 0 CHECK (transaction_count >= 0),
        transfer_total numeric(16,2) NOT NULL DEFAULT 0 CHECK (transfer_total >= 0),
        cost_total numeric(16,2) NOT NULL DEFAULT 0 CHECK (cost_total >= 0),
        margin_total numeric(16,2) NOT NULL DEFAULT 0,
        tax_total numeric(16,2) NOT NULL DEFAULT 0 CHECK (tax_total >= 0),
        total_amount numeric(16,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','confirmed','paid','disputed','cancelled')),
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_ic_settlement_window CHECK (period_end >= period_start)
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_ic_settlement_number ON ic_settlements (organization_id, settlement_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ic_settlement_org_status ON ic_settlements (organization_id, status, period)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ic_eliminations (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        settlement_id uuid,
        period varchar(7) NOT NULL DEFAULT '',
        transaction_id uuid,
        transaction_number varchar(40) NOT NULL DEFAULT '',
        elimination_type varchar(20) NOT NULL
          CHECK (elimination_type IN ('profit_in_inventory','dividend','loan_interest','receivable_payable','revenue_cost')),
        currency varchar(8) NOT NULL DEFAULT 'INR',
        amount numeric(16,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
        unrealised_pct numeric(8,4) NOT NULL DEFAULT 0
          CHECK (unrealised_pct >= 0 AND unrealised_pct <= 100),
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ic_elimination_period ON ic_eliminations (organization_id, period)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ic_elimination_transaction ON ic_eliminations (organization_id, transaction_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ic_elimination_settlement ON ic_eliminations (organization_id, settlement_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ic_events (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        agreement_id uuid,
        transaction_id uuid,
        settlement_id uuid,
        event_type varchar(24) NOT NULL
          CHECK (event_type IN ('agreement_created','agreement_activated','agreement_suspended','agreement_terminated','price_rule_created','price_rule_updated','transaction_created','transaction_confirmed','transaction_disputed','transaction_cancelled','settlement_created','settlement_confirmed','settlement_paid','elimination_posted')),
        summary varchar(240) NOT NULL DEFAULT '',
        detail text NOT NULL DEFAULT '',
        actor_id uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ic_event_org ON ic_events (organization_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ic_event_agreement ON ic_events (organization_id, agreement_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ic_event_transaction ON ic_events (organization_id, transaction_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'ic_events',
      'ic_eliminations',
      'ic_settlements',
      'ic_transactions',
      'ic_price_rules',
      'ic_agreements',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}