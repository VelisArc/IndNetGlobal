import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Inventory Optimization & Safety Stock: policies, reorder recommendations,
 * stockout risk analysis, and EOQ calculations. Additive and reversible;
 * PostgreSQL only, with SQLite parity provided by TypeORM synchronisation
 * in development.
 */
export class InventoryOptimization20261215030000 implements MigrationInterface {
  name = 'InventoryOptimization20261215030000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS inv_optimization_policies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        sku VARCHAR(100) NOT NULL,
        location_id UUID,
        location_code VARCHAR(100) NOT NULL DEFAULT '',
        policy_type VARCHAR(30) NOT NULL DEFAULT 'reorder_point'
          CHECK (policy_type IN ('min_max','reorder_point','eoq','periodic_review','continuous_review','jit')),
        safety_stock_method VARCHAR(40) NOT NULL DEFAULT 'service_level'
          CHECK (safety_stock_method IN ('fixed','percentage_of_demand','service_level','demand_variability','lead_time_variability','combined')),
        safety_stock_qty NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (safety_stock_qty >= 0),
        reorder_point NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (reorder_point >= 0),
        reorder_quantity NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (reorder_quantity >= 0),
        max_stock_qty NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (max_stock_qty >= 0),
        review_period_days INT NOT NULL DEFAULT 30 CHECK (review_period_days >= 1),
        lead_time_days INT NOT NULL DEFAULT 7 CHECK (lead_time_days >= 1),
        service_level NUMERIC(5,2) NOT NULL DEFAULT 95 CHECK (service_level >= 50 AND service_level <= 99.99),
        demand_forecast JSONB NOT NULL DEFAULT '[]'::jsonb,
        last_calculated TIMESTAMPTZ,
        next_review_due TIMESTAMPTZ,
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inv_policy_org_sku_loc" ON inv_optimization_policies (organization_id, sku, location_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_inv_policy_org_sku" ON inv_optimization_policies (organization_id, sku)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS inv_reorder_recommendations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        reorder_number VARCHAR(60) NOT NULL,
        sku VARCHAR(100) NOT NULL,
        location_id UUID,
        location_code VARCHAR(100) NOT NULL DEFAULT '',
        current_stock NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
        reorder_point NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (reorder_point >= 0),
        recommended_qty NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (recommended_qty >= 0),
        estimated_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (estimated_cost >= 0),
        priority VARCHAR(20) NOT NULL DEFAULT 'medium'
          CHECK (priority IN ('low','medium','high','critical')),
        reason TEXT NOT NULL DEFAULT '',
        supplier_id UUID,
        supplier_name VARCHAR(160) NOT NULL DEFAULT '',
        lead_time_days INT NOT NULL DEFAULT 7 CHECK (lead_time_days >= 1),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','recommended','approved','ordered','received','cancelled')),
        notes TEXT NOT NULL DEFAULT '',
        approved_by UUID,
        approved_at TIMESTAMPTZ,
        ordered_by UUID,
        ordered_at TIMESTAMPTZ,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inv_reorder_org_number" ON inv_reorder_recommendations (organization_id, reorder_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_inv_reorder_org_status" ON inv_reorder_recommendations (organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_inv_reorder_org_priority" ON inv_reorder_recommendations (organization_id, priority)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS inv_stockout_risk (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        sku VARCHAR(100) NOT NULL,
        location_id UUID,
        location_code VARCHAR(100) NOT NULL DEFAULT '',
        current_stock NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
        daily_demand_rate NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (daily_demand_rate >= 0),
        estimated_stockout_date TIMESTAMPTZ,
        days_until_stockout INT NOT NULL DEFAULT 0 CHECK (days_until_stockout >= 0),
        risk_level VARCHAR(20) NOT NULL DEFAULT 'low'
          CHECK (risk_level IN ('low','medium','high','critical')),
        recommended_action TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_inv_stockout_org_sku" ON inv_stockout_risk (organization_id, sku)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_inv_stockout_org_date" ON inv_stockout_risk (organization_id, estimated_stockout_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS inv_eoq_calculation (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        sku VARCHAR(100) NOT NULL,
        location_id UUID,
        location_code VARCHAR(100) NOT NULL DEFAULT '',
        annual_demand NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (annual_demand >= 0),
        ordering_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (ordering_cost >= 0),
        holding_cost_per_unit NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (holding_cost_per_unit >= 0),
        unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
        eoq_quantity NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (eoq_quantity >= 0),
        total_annual_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_annual_cost >= 0),
        number_of_orders_per_year INT NOT NULL DEFAULT 0 CHECK (number_of_orders_per_year >= 0),
        time_between_orders_days INT NOT NULL DEFAULT 0 CHECK (time_between_orders_days >= 0),
        last_calculated TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inv_eoq_org_sku_loc" ON inv_eoq_calculation (organization_id, sku, location_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS inv_eoq_calculation`);
    await runner.query(`DROP TABLE IF EXISTS inv_stockout_risk`);
    await runner.query(`DROP TABLE IF EXISTS inv_reorder_recommendations`);
    await runner.query(`DROP TABLE IF EXISTS inv_optimization_policies`);
  }
}
