import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Available-to-Promise (ATP) / Capable-to-Promise (CTP) Engine.
 *
 * Tables:
 *   atp_demand       - consumption lines (sales orders, POs, production, forecasts, manual)
 *   atp_supply       - availability lines (on-hand, POs, production, transfers, safety stock)
 *   atp_snapshots    - cached ATP/CTP calculation results
 *   atp_promises     - pegged commitments linking demand to supply
 *   atp_policies     - configuration per item/warehouse
 *   atp_events       - append-only timeline
 */
export class AtpCtpEngine20261220010000 implements MigrationInterface {
  name = 'AtpCtpEngine20261220010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS atp_demand (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        item_id UUID NOT NULL,
        item_code VARCHAR(100) NOT NULL,
        item_name VARCHAR(200) NOT NULL,
        warehouse_id UUID,
        warehouse_code VARCHAR(40),
        demand_type VARCHAR(30) NOT NULL CHECK (demand_type IN ('sales_order','purchase_order','production_order','transfer_order','forecast','manual')),
        source_id UUID,
        source_code VARCHAR(60),
        quantity NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
        required_date DATE NOT NULL,
        priority NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (priority >= 0 AND priority <= 1000),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_demand_org ON atp_demand(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_demand_item ON atp_demand(organization_id, item_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_demand_date ON atp_demand(organization_id, required_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_demand_type ON atp_demand(organization_id, demand_type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS atp_supply (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        item_id UUID NOT NULL,
        item_code VARCHAR(100) NOT NULL,
        item_name VARCHAR(200) NOT NULL,
        warehouse_id UUID,
        warehouse_code VARCHAR(40),
        supply_type VARCHAR(30) NOT NULL CHECK (supply_type IN ('purchase_order','production_order','transfer_in','stock_receipt','on_hand','safety_stock')),
        source_id UUID,
        source_code VARCHAR(60),
        quantity NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
        available_date DATE NOT NULL,
        committed_quantity NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (committed_quantity >= 0),
        expires_on DATE,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_supply_org ON atp_supply(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_supply_item ON atp_supply(organization_id, item_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_supply_date ON atp_supply(organization_id, available_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_supply_type ON atp_supply(organization_id, supply_type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS atp_snapshots (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        item_id UUID NOT NULL,
        item_code VARCHAR(100) NOT NULL,
        item_name VARCHAR(200) NOT NULL,
        warehouse_id UUID,
        warehouse_code VARCHAR(40),
        snapshot_date DATE NOT NULL,
        horizon VARCHAR(20) NOT NULL CHECK (horizon IN ('daily','weekly','monthly')),
        on_hand NUMERIC(18,4) NOT NULL DEFAULT 0,
        available_to_promise NUMERIC(18,4) NOT NULL DEFAULT 0,
        capable_to_promise NUMERIC(18,4) NOT NULL DEFAULT 0,
        net_change NUMERIC(18,4) NOT NULL DEFAULT 0,
        first_promise_date DATE,
        first_cp_promise_date DATE,
        daily_netting JSONB,
        weekly_netting JSONB,
        monthly_netting JSONB,
        total_demand NUMERIC(18,4) NOT NULL DEFAULT 0,
        total_supply NUMERIC(18,4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_atp_snapshot UNIQUE (organization_id, item_id, warehouse_id, snapshot_date, horizon)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_snapshot_org ON atp_snapshots(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_snapshot_item ON atp_snapshots(organization_id, item_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_snapshot_date ON atp_snapshots(organization_id, snapshot_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_snapshot_horizon ON atp_snapshots(organization_id, horizon)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS atp_promises (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        demand_id UUID NOT NULL REFERENCES atp_demand(id) ON DELETE RESTRICT,
        supply_id UUID REFERENCES atp_supply(id) ON DELETE SET NULL,
        item_id UUID NOT NULL,
        quantity NUMERIC(18,4) NOT NULL CHECK (quantity > 0),
        promised_date DATE NOT NULL,
        is_ctp BOOLEAN NOT NULL DEFAULT FALSE,
        peg_chain JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_promise_org ON atp_promises(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_promise_demand ON atp_promises(organization_id, demand_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_promise_supply ON atp_promises(organization_id, supply_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_promise_date ON atp_promises(organization_id, promised_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS atp_policies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        item_id UUID,
        warehouse_id UUID,
        time_fence_days INTEGER NOT NULL DEFAULT 0 CHECK (time_fence_days >= 0 AND time_fence_days <= 365),
        demand_time_fence_days INTEGER NOT NULL DEFAULT 0 CHECK (demand_time_fence_days >= 0 AND demand_time_fence_days <= 365),
        supply_time_fence_days INTEGER NOT NULL DEFAULT 0 CHECK (supply_time_fence_days >= 0 AND supply_time_fence_days <= 365),
        horizon_days INTEGER NOT NULL DEFAULT 90 CHECK (horizon_days >= 1 AND horizon_days <= 3650),
        include_safety_stock BOOLEAN NOT NULL DEFAULT TRUE,
        include_on_hand BOOLEAN NOT NULL DEFAULT TRUE,
        include_purchase_orders BOOLEAN NOT NULL DEFAULT TRUE,
        include_production_orders BOOLEAN NOT NULL DEFAULT TRUE,
        include_transfers_in BOOLEAN NOT NULL DEFAULT TRUE,
        include_forecasts BOOLEAN NOT NULL DEFAULT FALSE,
        consumption_method VARCHAR(20) NOT NULL DEFAULT 'forward' CHECK (consumption_method IN ('forward','backward')),
        pegging_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        auto_promise BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_atp_policy UNIQUE (organization_id, item_id, warehouse_id)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_policy_org ON atp_policies(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_policy_item ON atp_policies(organization_id, item_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_policy_warehouse ON atp_policies(organization_id, warehouse_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS atp_events (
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
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_event_org ON atp_events(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_atp_event_entity ON atp_events(organization_id, entity_type, entity_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS atp_events`);
    await runner.query(`DROP TABLE IF EXISTS atp_policies`);
    await runner.query(`DROP TABLE IF EXISTS atp_promises`);
    await runner.query(`DROP TABLE IF EXISTS atp_snapshots`);
    await runner.query(`DROP TABLE IF EXISTS atp_supply`);
    await runner.query(`DROP TABLE IF EXISTS atp_demand`);
  }
}