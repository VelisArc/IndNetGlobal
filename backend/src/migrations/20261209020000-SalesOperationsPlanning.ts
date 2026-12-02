import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sales & Operations Planning: consensus cycles, demand/supply plans,
 * reconciliation gaps, scenarios, consensus decisions and KPI snapshots.
 * Additive-only; children are dropped before parents on rollback.
 * Tenant isolation is enforced in the application layer, so no blocking FKs.
 */
export class SalesOperationsPlanning20261209020000 implements MigrationInterface {
  name = 'SalesOperationsPlanning20261209020000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sop_cycle (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        cycle_number VARCHAR(40) NOT NULL,
        period VARCHAR(7) NOT NULL CHECK (LENGTH(period) = 7),
        period_start DATE,
        period_end DATE,
        status VARCHAR(24) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','data_collection','reconciled','consensus','approved','published','cancelled')),
        demand_owner_user_id UUID,
        supply_owner_user_id UUID,
        notes TEXT NOT NULL DEFAULT '',
        approved_at TIMESTAMPTZ,
        approved_by UUID,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_sop_cycle_number" ON sop_cycle (organization_id, cycle_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sop_cycle_org_status" ON sop_cycle (organization_id, status, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sop_demand_plan (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        cycle_id UUID NOT NULL,
        sku VARCHAR(80) NOT NULL,
        category VARCHAR(80) NOT NULL DEFAULT '',
        period VARCHAR(7) NOT NULL,
        forecast_quantity DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (forecast_quantity >= 0),
        pipeline_quantity DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (pipeline_quantity >= 0),
        actual_quantity DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (actual_quantity >= 0),
        unit VARCHAR(20) NOT NULL DEFAULT 'pcs',
        source VARCHAR(16) NOT NULL DEFAULT 'manual'
          CHECK (source IN ('forecast','crm','manual','upload')),
        confidence INT NOT NULL DEFAULT 70 CHECK (confidence BETWEEN 0 AND 100),
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_sop_demand_sku_period" ON sop_demand_plan (organization_id, cycle_id, sku, period)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sop_demand_org_cycle" ON sop_demand_plan (organization_id, cycle_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sop_supply_plan (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        cycle_id UUID NOT NULL,
        sku VARCHAR(80) NOT NULL,
        period VARCHAR(7) NOT NULL,
        opening_stock DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (opening_stock >= 0),
        planned_receipts DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (planned_receipts >= 0),
        planned_production DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (planned_production >= 0),
        capacity_quantity DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (capacity_quantity >= 0),
        lead_time_days INT NOT NULL DEFAULT 0 CHECK (lead_time_days >= 0),
        supplier_id UUID,
        unit VARCHAR(20) NOT NULL DEFAULT 'pcs',
        constraints JSON NOT NULL DEFAULT '[]'::json,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_sop_supply_sku_period" ON sop_supply_plan (organization_id, cycle_id, sku, period)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sop_supply_org_cycle" ON sop_supply_plan (organization_id, cycle_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sop_gap_analysis (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        cycle_id UUID NOT NULL,
        sku VARCHAR(80) NOT NULL,
        demand_quantity DOUBLE PRECISION NOT NULL DEFAULT 0,
        supply_quantity DOUBLE PRECISION NOT NULL DEFAULT 0,
        gap_quantity DOUBLE PRECISION NOT NULL DEFAULT 0,
        coverage_days DOUBLE PRECISION NOT NULL DEFAULT 0,
        fill_rate DOUBLE PRECISION NOT NULL DEFAULT 1 CHECK (fill_rate >= 0 AND fill_rate <= 1),
        severity VARCHAR(16) NOT NULL DEFAULT 'balanced'
          CHECK (severity IN ('balanced','watch','at_risk','critical')),
        recommendation TEXT NOT NULL DEFAULT '',
        computed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_sop_gap_cycle_sku" ON sop_gap_analysis (organization_id, cycle_id, sku)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sop_gap_org_severity" ON sop_gap_analysis (organization_id, severity)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sop_scenario (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        cycle_id UUID NOT NULL,
        name VARCHAR(160) NOT NULL,
        demand_multiplier DOUBLE PRECISION NOT NULL DEFAULT 1,
        supply_multiplier DOUBLE PRECISION NOT NULL DEFAULT 1,
        lead_time_delta_days DOUBLE PRECISION NOT NULL DEFAULT 0,
        price_multiplier DOUBLE PRECISION NOT NULL DEFAULT 1,
        status VARCHAR(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','evaluated','archived')),
        results_json JSON NOT NULL DEFAULT '{}'::json,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sop_scenario_org_cycle" ON sop_scenario (organization_id, cycle_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sop_consensus_decision (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        cycle_id UUID NOT NULL,
        decision VARCHAR(16) NOT NULL
          CHECK (decision IN ('accept','rebalance','escalate','reject')),
        rationale TEXT NOT NULL DEFAULT '',
        decided_by UUID,
        decided_at TIMESTAMPTZ,
        follow_up_tasks JSON NOT NULL DEFAULT '[]'::json,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sop_consensus_org_cycle" ON sop_consensus_decision (organization_id, cycle_id, decided_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sop_kpi_snapshot (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        cycle_id UUID NOT NULL,
        metrics JSON NOT NULL DEFAULT '{}'::json,
        captured_at TIMESTAMPTZ,
        capture_day VARCHAR(10) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_sop_kpi_capture_day" ON sop_kpi_snapshot (organization_id, cycle_id, capture_day)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sop_kpi_org_captured" ON sop_kpi_snapshot (organization_id, captured_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS sop_kpi_snapshot');
    await runner.query('DROP TABLE IF EXISTS sop_consensus_decision');
    await runner.query('DROP TABLE IF EXISTS sop_scenario');
    await runner.query('DROP TABLE IF EXISTS sop_gap_analysis');
    await runner.query('DROP TABLE IF EXISTS sop_supply_plan');
    await runner.query('DROP TABLE IF EXISTS sop_demand_plan');
    await runner.query('DROP TABLE IF EXISTS sop_cycle');
  }
}
