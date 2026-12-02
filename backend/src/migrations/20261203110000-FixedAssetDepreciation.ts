import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Fixed-asset register, depreciation runs/entries and asset movements.
 */
export class FixedAssetDepreciation20261203110000 implements MigrationInterface {
  name = 'FixedAssetDepreciation20261203110000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS fixed_assets (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      asset_code varchar(60) NOT NULL,
      name varchar(250) NOT NULL,
      description text NOT NULL DEFAULT '',
      category varchar(40) NOT NULL DEFAULT 'other',
      source_reference varchar(64),
      capitalized_date date NOT NULL,
      in_service_date date,
      custodian varchar(120) NOT NULL DEFAULT '',
      location varchar(120) NOT NULL DEFAULT '',
      supplier_id varchar(64),
      supplier_name varchar(250) NOT NULL DEFAULT '',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      cost numeric(15,2) NOT NULL DEFAULT 0,
      salvage_value numeric(15,2) NOT NULL DEFAULT 0,
      method varchar(40) NOT NULL DEFAULT 'straight_line',
      useful_life_months integer NOT NULL DEFAULT 60,
      rate_percent numeric(6,2) NOT NULL DEFAULT 20,
      produced_quantity numeric(15,2) NOT NULL DEFAULT 0,
      total_quantity numeric(15,2) NOT NULL DEFAULT 0,
      accumulated_depreciation numeric(15,2) NOT NULL DEFAULT 0,
      book_value numeric(15,2) NOT NULL DEFAULT 0,
      last_depreciated_through date,
      status varchar(40) NOT NULL DEFAULT 'active',
      notes text NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_by varchar(64),
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_fixed_asset_status" CHECK (status IN ('active','under_construction','idle','impaired','disposed','written_off')),
      CONSTRAINT "CHK_fixed_asset_method" CHECK (method IN ('straight_line','declining_balance','units_of_production','none')),
      CONSTRAINT "CHK_fixed_asset_cost" CHECK (cost >= 0),
      CONSTRAINT "CHK_fixed_asset_salvage" CHECK (salvage_value >= 0 AND salvage_value <= cost),
      CONSTRAINT "CHK_fixed_asset_life" CHECK (useful_life_months >= 0 AND useful_life_months <= 1200),
      CONSTRAINT "CHK_fixed_asset_book" CHECK (book_value >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_fixed_asset_org_code" ON fixed_assets (organization_id, asset_code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_fixed_asset_org_status" ON fixed_assets (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_fixed_asset_org_category" ON fixed_assets (organization_id, category)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS depreciation_runs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      period varchar(32) NOT NULL,
      period_start date NOT NULL,
      period_end date NOT NULL,
      asset_count integer NOT NULL DEFAULT 0,
      total_amount numeric(15,2) NOT NULL DEFAULT 0,
      skipped_count integer NOT NULL DEFAULT 0,
      status varchar(20) NOT NULL DEFAULT 'draft',
      posted_by varchar(64),
      posted_at timestamp,
      reversed_by varchar(64),
      reversed_at timestamp,
      created_by varchar(64),
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_depreciation_run_status" CHECK (status IN ('draft','posted','reversed')),
      CONSTRAINT "CHK_depreciation_run_amounts" CHECK (total_amount >= 0 AND asset_count >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_depreciation_run_period" ON depreciation_runs (organization_id, period)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_depreciation_run_org_status" ON depreciation_runs (organization_id, status)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS depreciation_entries (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      run_id varchar(64) NOT NULL,
      asset_id varchar(64) NOT NULL,
      asset_code varchar(60) NOT NULL,
      asset_name varchar(250) NOT NULL DEFAULT '',
      period varchar(32) NOT NULL,
      method varchar(40) NOT NULL DEFAULT 'straight_line',
      mode varchar(20) NOT NULL DEFAULT 'charge',
      amount numeric(15,2) NOT NULL DEFAULT 0,
      accumulated_before numeric(15,2) NOT NULL DEFAULT 0,
      accumulated_after numeric(15,2) NOT NULL DEFAULT 0,
      book_before numeric(15,2) NOT NULL DEFAULT 0,
      book_after numeric(15,2) NOT NULL DEFAULT 0,
      life_fraction numeric(6,4) NOT NULL DEFAULT 0,
      skip_reason text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_depreciation_entry_mode" CHECK (mode IN ('charge','reversal')),
      CONSTRAINT "CHK_depreciation_entry_amount" CHECK (amount >= 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_depreciation_entry_run" ON depreciation_entries (run_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_depreciation_entry_asset" ON depreciation_entries (organization_id, asset_id, period)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS asset_movements (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      asset_id varchar(64) NOT NULL,
      asset_code varchar(60) NOT NULL,
      kind varchar(40) NOT NULL,
      amount_before numeric(15,2) NOT NULL DEFAULT 0,
      amount_after numeric(15,2) NOT NULL DEFAULT 0,
      book_before numeric(15,2) NOT NULL DEFAULT 0,
      book_after numeric(15,2) NOT NULL DEFAULT 0,
      detail varchar(250) NOT NULL DEFAULT '',
      linked_reference varchar(64),
      created_by varchar(64),
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_asset_movement_kind" CHECK (kind IN ('capitalized','revaluation','transfer','disposal','impairment','write_off'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_asset_movement_asset" ON asset_movements (organization_id, asset_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_asset_movement_org" ON asset_movements (organization_id, kind)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS asset_movements`);
    await runner.query(`DROP TABLE IF EXISTS depreciation_entries`);
    await runner.query(`DROP TABLE IF EXISTS depreciation_runs`);
    await runner.query(`DROP TABLE IF EXISTS fixed_assets`);
  }
}