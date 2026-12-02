import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Asset & Maintenance Management (CMMS): asset register, preventive maintenance
 * plans, work orders and calibration certificates.
 */
export class AssetMaintenanceCmms20261130131000 implements MigrationInterface {
  name = 'AssetMaintenanceCmms20261130131000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS asset_assets (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      asset_tag varchar(80) NOT NULL,
      name varchar(300) NOT NULL,
      category varchar(24) NOT NULL DEFAULT 'machine',
      serial_number varchar(120),
      manufacturer varchar(200),
      model varchar(200),
      location varchar(200),
      criticality varchar(20) NOT NULL DEFAULT 'medium',
      status varchar(24) NOT NULL DEFAULT 'operational',
      purchase_date date,
      purchase_cost numeric(15,2),
      currency varchar(10) NOT NULL DEFAULT 'INR',
      warranty_expiry date,
      running_hours numeric(12,2) NOT NULL DEFAULT 0,
      last_maintenance_at timestamp,
      next_maintenance_at timestamp,
      notes text NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_asset_assets_category" CHECK (category IN ('machine','tooling','vehicle','it','facility','instrument','other')),
      CONSTRAINT "CHK_asset_assets_criticality" CHECK (criticality IN ('low','medium','high','critical')),
      CONSTRAINT "CHK_asset_assets_status" CHECK (status IN ('operational','maintenance','breakdown','retired')),
      CONSTRAINT "CHK_asset_assets_cost" CHECK (purchase_cost IS NULL OR purchase_cost >= 0),
      CONSTRAINT "CHK_asset_assets_hours" CHECK (running_hours >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_asset_assets_tag" ON asset_assets (organization_id, asset_tag)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_asset_assets_org_status" ON asset_assets (organization_id, status, criticality, created_at DESC)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS asset_maintenance_plans (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      asset_id uuid NOT NULL REFERENCES asset_assets(id) ON DELETE CASCADE,
      name varchar(300) NOT NULL,
      plan_type varchar(20) NOT NULL DEFAULT 'preventive',
      frequency varchar(20) NOT NULL DEFAULT 'monthly',
      interval_value integer NOT NULL DEFAULT 1,
      assigned_to varchar(160),
      checklist text NOT NULL DEFAULT '[]',
      estimated_cost numeric(15,2),
      is_active boolean NOT NULL DEFAULT true,
      last_completed_at timestamp,
      next_due_at timestamp,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_asset_plans_type" CHECK (plan_type IN ('preventive','predictive','inspection','calibration')),
      CONSTRAINT "CHK_asset_plans_frequency" CHECK (frequency IN ('daily','weekly','monthly','quarterly','half_yearly','yearly','runtime_hours')),
      CONSTRAINT "CHK_asset_plans_interval" CHECK (interval_value >= 1),
      CONSTRAINT "CHK_asset_plans_cost" CHECK (estimated_cost IS NULL OR estimated_cost >= 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_asset_plans_org_asset" ON asset_maintenance_plans (organization_id, asset_id, next_due_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_asset_plans_org_due" ON asset_maintenance_plans (organization_id, is_active, next_due_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS asset_work_orders (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      work_order_number varchar(80) NOT NULL,
      asset_id uuid NOT NULL REFERENCES asset_assets(id) ON DELETE CASCADE,
      plan_id uuid REFERENCES asset_maintenance_plans(id) ON DELETE SET NULL,
      work_type varchar(20) NOT NULL DEFAULT 'corrective',
      status varchar(20) NOT NULL DEFAULT 'open',
      priority varchar(20) NOT NULL DEFAULT 'medium',
      description text,
      reported_by varchar(160),
      assigned_to varchar(160),
      scheduled_at timestamp,
      started_at timestamp,
      completed_at timestamp,
      downtime_minutes integer NOT NULL DEFAULT 0,
      labor_hours numeric(8,2) NOT NULL DEFAULT 0,
      parts_cost numeric(15,2) NOT NULL DEFAULT 0,
      total_cost numeric(15,2) NOT NULL DEFAULT 0,
      resolution text,
      checklist_results text NOT NULL DEFAULT '[]',
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_asset_wo_type" CHECK (work_type IN ('preventive','corrective','calibration','inspection','breakdown')),
      CONSTRAINT "CHK_asset_wo_status" CHECK (status IN ('open','scheduled','in_progress','completed','deferred','cancelled')),
      CONSTRAINT "CHK_asset_wo_priority" CHECK (priority IN ('low','medium','high','emergency')),
      CONSTRAINT "CHK_asset_wo_downtime" CHECK (downtime_minutes >= 0),
      CONSTRAINT "CHK_asset_wo_labor" CHECK (labor_hours >= 0),
      CONSTRAINT "CHK_asset_wo_parts" CHECK (parts_cost >= 0),
      CONSTRAINT "CHK_asset_wo_total" CHECK (total_cost >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_asset_wo_number" ON asset_work_orders (organization_id, work_order_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_asset_wo_org_status" ON asset_work_orders (organization_id, status, work_type, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_asset_wo_org_asset" ON asset_work_orders (organization_id, asset_id, created_at DESC)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS asset_calibrations (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      asset_id uuid NOT NULL REFERENCES asset_assets(id) ON DELETE CASCADE,
      certificate_number varchar(120) NOT NULL,
      calibration_date date NOT NULL,
      due_date date NOT NULL,
      performed_by varchar(200) NOT NULL,
      method varchar(200),
      standard_reference varchar(200),
      result varchar(20) NOT NULL DEFAULT 'pass',
      deviation varchar(300),
      notes text,
      status varchar(20) NOT NULL DEFAULT 'valid',
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_asset_cal_result" CHECK (result IN ('pass','fail','limited')),
      CONSTRAINT "CHK_asset_cal_status" CHECK (status IN ('valid','due','expired','recalled')),
      CONSTRAINT "CHK_asset_cal_dates" CHECK (due_date >= calibration_date)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_asset_cal_org_asset" ON asset_calibrations (organization_id, asset_id, due_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_asset_cal_org_status" ON asset_calibrations (organization_id, status, due_date)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS asset_calibrations');
    await runner.query('DROP TABLE IF EXISTS asset_work_orders');
    await runner.query('DROP TABLE IF EXISTS asset_maintenance_plans');
    await runner.query('DROP TABLE IF EXISTS asset_assets');
  }
}