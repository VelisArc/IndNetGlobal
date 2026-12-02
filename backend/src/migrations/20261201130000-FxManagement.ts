import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Multi-Currency & FX Management: FX rates, conversions, gain/loss.
 */
export class FxManagement20261201130000 implements MigrationInterface {
  name = 'FxManagement20261201130000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS fx_rates (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      base_currency varchar(3) NOT NULL,
      quote_currency varchar(3) NOT NULL,
      rate numeric(14,6) NOT NULL,
      rate_type varchar(20) NOT NULL DEFAULT 'spot',
      source varchar(100),
      effective_at date NOT NULL,
      fetched_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_fx_rate_pair" ON fx_rates (base_currency, quote_currency)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_fx_rate_pair_effective" ON fx_rates (base_currency, quote_currency, effective_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS fx_conversions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      from_currency varchar(3) NOT NULL,
      to_currency varchar(3) NOT NULL,
      from_amount numeric(14,4) NOT NULL,
      rate numeric(14,6) NOT NULL,
      to_amount numeric(14,4) NOT NULL,
      fee_amount numeric(14,4) NOT NULL DEFAULT 0,
      fee_currency varchar(3) NOT NULL DEFAULT 'INR',
      status varchar(20) NOT NULL DEFAULT 'completed',
      reference text,
      notes text,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_fx_conversion_org_status" ON fx_conversions (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_fx_conversion_org_created" ON fx_conversions (organization_id, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS fx_gain_loss (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      currency varchar(3) NOT NULL,
      accounting_period varchar(20) NOT NULL,
      realized_gain numeric(14,4) NOT NULL DEFAULT 0,
      realized_loss numeric(14,4) NOT NULL DEFAULT 0,
      unrealized_gain numeric(14,4) NOT NULL DEFAULT 0,
      unrealized_loss numeric(14,4) NOT NULL DEFAULT 0,
      period_start date NOT NULL,
      period_end date NOT NULL,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_fx_gainloss_org_period" ON fx_gain_loss (organization_id, accounting_period)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_fx_gainloss_org_created" ON fx_gain_loss (organization_id, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS fx_gain_loss');
    await runner.query('DROP TABLE IF EXISTS fx_conversions');
    await runner.query('DROP TABLE IF EXISTS fx_rates');
  }
}
