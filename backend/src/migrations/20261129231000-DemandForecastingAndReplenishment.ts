import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Demand forecasting engine: per-item statistical forecasts, organization
 * forecasting policy and forecast-driven reorder recommendations.
 *
 * Additive schema only; safe to run on databases created by the baseline.
 */
export class DemandForecastingAndReplenishment20261129231000
  implements MigrationInterface
{
  name = 'DemandForecastingAndReplenishment20261129231000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS forecasting_policies (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      service_level numeric(5,4) NOT NULL DEFAULT 0.95,
      review_period integer NOT NULL DEFAULT 1,
      horizon integer NOT NULL DEFAULT 6,
      history_window integer NOT NULL DEFAULT 18,
      ordering_cost numeric(14,2) NOT NULL DEFAULT 500,
      holding_rate numeric(5,4) NOT NULL DEFAULT 0.25,
      default_lead_time integer NOT NULL DEFAULT 1,
      auto_recommend boolean NOT NULL DEFAULT true,
      min_cover_periods integer NOT NULL DEFAULT 0,
      min_demand_threshold numeric(14,4) NOT NULL DEFAULT 0,
      paused boolean NOT NULL DEFAULT false,
      item_overrides json NOT NULL DEFAULT '[]',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      last_sweep_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_forecasting_policy_service_level" CHECK (service_level >= 0.5 AND service_level <= 0.999),
      CONSTRAINT "CHK_forecasting_policy_review" CHECK (review_period >= 1 AND review_period <= 90),
      CONSTRAINT "CHK_forecasting_policy_horizon" CHECK (horizon >= 1 AND horizon <= 24),
      CONSTRAINT "CHK_forecasting_policy_history" CHECK (history_window >= 6 AND history_window <= 60)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_forecasting_policy_org" ON forecasting_policies (organization_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS demand_forecasts (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      item_id uuid NOT NULL,
      warehouse_id uuid,
      run_id varchar(60) NOT NULL,
      sku varchar(100) NOT NULL,
      item_name varchar(300) NOT NULL DEFAULT '',
      model varchar(20) NOT NULL DEFAULT 'holt',
      grade varchar(20) NOT NULL DEFAULT 'provisional',
      status varchar(20) NOT NULL DEFAULT 'fresh',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      history_periods integer NOT NULL DEFAULT 0,
      horizon integer NOT NULL DEFAULT 6,
      points json NOT NULL DEFAULT '[]',
      base_demand numeric(14,4) NOT NULL DEFAULT 0,
      sigma numeric(14,4) NOT NULL DEFAULT 0,
      trend numeric(14,4) NOT NULL DEFAULT 0,
      seasonal_factors json,
      seasonal_confidence numeric(8,4) NOT NULL DEFAULT 1,
      backtest json,
      manual_adjustment numeric(14,4) NOT NULL DEFAULT 0,
      notes varchar(200) NOT NULL DEFAULT '',
      run_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_demand_forecast_model" CHECK (model IN ('holt','wma')),
      CONSTRAINT "CHK_demand_forecast_grade" CHECK (grade IN ('insufficient_data','provisional','reliable')),
      CONSTRAINT "CHK_demand_forecast_status" CHECK (status IN ('fresh','stale','superseded')),
      CONSTRAINT "CHK_demand_forecast_history" CHECK (history_periods >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_demand_forecast_item_run" ON demand_forecasts (organization_id, item_id, run_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_demand_forecasts_org_item" ON demand_forecasts (organization_id, item_id, created_at DESC)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS reorder_recommendations (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      recommendation_number varchar(60) NOT NULL,
      forecast_id uuid,
      item_id uuid NOT NULL,
      warehouse_id uuid,
      sku varchar(100) NOT NULL,
      item_name varchar(300) NOT NULL DEFAULT '',
      supplier_id uuid,
      supplier_name varchar(300) NOT NULL DEFAULT '',
      status varchar(20) NOT NULL DEFAULT 'pending',
      needed_by date,
      suggested_quantity numeric(14,4) NOT NULL DEFAULT 0,
      reorder_point numeric(14,4) NOT NULL DEFAULT 0,
      safety_stock numeric(14,4) NOT NULL DEFAULT 0,
      cycle_stock numeric(14,4) NOT NULL DEFAULT 0,
      economic_order_quantity numeric(14,4) NOT NULL DEFAULT 0,
      unit_cost numeric(12,2) NOT NULL DEFAULT 0,
      estimated_cost numeric(16,2) NOT NULL DEFAULT 0,
      projected_stock numeric(14,4) NOT NULL DEFAULT 0,
      cover_periods numeric(14,4),
      priority varchar(20) NOT NULL DEFAULT 'medium',
      confidence numeric(4,2) NOT NULL DEFAULT 0,
      mape numeric(6,2),
      currency varchar(20) NOT NULL DEFAULT 'INR',
      adjustments json NOT NULL DEFAULT '[]',
      rationale text NOT NULL DEFAULT '',
      converted_po_id uuid,
      converted_po_number varchar(100),
      decided_by uuid,
      decided_by_name varchar(200) NOT NULL DEFAULT '',
      decided_at timestamp,
      decision_reason varchar(300) NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_reorder_recommendation_status" CHECK (status IN ('pending','accepted','rejected','expired','converted')),
      CONSTRAINT "CHK_reorder_recommendation_priority" CHECK (priority IN ('low','medium','high','critical'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_reorder_recommendation_number" ON reorder_recommendations (organization_id, recommendation_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reorder_recommendations_org_status" ON reorder_recommendations (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reorder_recommendations_item" ON reorder_recommendations (organization_id, item_id, status)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS reorder_recommendations');
    await runner.query('DROP TABLE IF EXISTS demand_forecasts');
    await runner.query('DROP TABLE IF EXISTS forecasting_policies');
  }
}