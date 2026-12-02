import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Usage metering and billing: meters, idempotent events, materialised
 * aggregation windows and rated invoice lines. Additive and reversible.
 */
export class UsageBilling20261218030300 implements MigrationInterface {
  name = 'UsageBilling20261218030300';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS usage_meters (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        meter_code varchar(80) NOT NULL,
        name varchar(240) NOT NULL,
        event_name varchar(120) NOT NULL,
        aggregation varchar(16) NOT NULL
          CHECK (aggregation IN ('sum','count','max','last','unique_count')),
        unit varchar(40) NOT NULL DEFAULT 'units',
        billing_period varchar(12) NOT NULL DEFAULT 'monthly'
          CHECK (billing_period IN ('daily','weekly','monthly')),
        unit_price numeric(18,4) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
        currency varchar(3) NOT NULL DEFAULT 'INR',
        quota_per_period numeric(18,4) NOT NULL DEFAULT 0 CHECK (quota_per_period >= 0),
        is_active boolean NOT NULL DEFAULT true,
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_usage_meter_code ON usage_meters (organization_id, meter_code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_usage_meter_org ON usage_meters (organization_id, is_active)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS usage_events (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        event_id varchar(120) NOT NULL,
        meter_id uuid NOT NULL REFERENCES usage_meters(id) ON DELETE CASCADE,
        subject_type varchar(24) NOT NULL DEFAULT 'organization',
        subject_id uuid NOT NULL,
        quantity numeric(18,4) NOT NULL DEFAULT 1 CHECK (quantity > 0),
        occurred_at timestamptz NOT NULL,
        metadata jsonb,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_usage_event_id ON usage_events (organization_id, event_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_usage_event_meter_time ON usage_events (organization_id, meter_id, occurred_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_usage_event_subject ON usage_events (organization_id, subject_type, subject_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS usage_aggregates (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        meter_id uuid NOT NULL REFERENCES usage_meters(id) ON DELETE CASCADE,
        subject_type varchar(24) NOT NULL DEFAULT 'organization',
        subject_id uuid NOT NULL,
        window_start timestamptz NOT NULL,
        window_end timestamptz NOT NULL,
        period_label varchar(40) NOT NULL DEFAULT '',
        total_quantity numeric(18,4) NOT NULL DEFAULT 0 CHECK (total_quantity >= 0),
        event_count integer NOT NULL DEFAULT 0 CHECK (event_count >= 0),
        overage_quantity numeric(18,4) NOT NULL DEFAULT 0 CHECK (overage_quantity >= 0),
        quota numeric(18,4) NOT NULL DEFAULT 0 CHECK (quota >= 0),
        rated_amount numeric(18,2) NOT NULL DEFAULT 0 CHECK (rated_amount >= 0),
        currency varchar(3) NOT NULL DEFAULT 'INR',
        status varchar(12) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','closed','invoiced')),
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_usage_aggregate_window ON usage_aggregates (organization_id, meter_id, subject_type, subject_id, window_start)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_usage_aggregate_meter ON usage_aggregates (organization_id, meter_id, window_start)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS usage_invoice_lines (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        line_number varchar(40) NOT NULL,
        aggregate_id uuid NOT NULL REFERENCES usage_aggregates(id) ON DELETE CASCADE,
        meter_id uuid NOT NULL,
        subject_type varchar(24) NOT NULL DEFAULT 'organization',
        subject_id uuid NOT NULL,
        period_label varchar(40) NOT NULL DEFAULT '',
        quantity numeric(18,4) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
        unit_price numeric(18,4) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
        amount numeric(18,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
        currency varchar(3) NOT NULL DEFAULT 'INR',
        status varchar(12) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','issued','void')),
        issued_by uuid,
        issued_at timestamptz,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_usage_line_aggregate ON usage_invoice_lines (organization_id, aggregate_id)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_usage_line_number ON usage_invoice_lines (organization_id, line_number)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS usage_invoice_lines`);
    await runner.query(`DROP TABLE IF EXISTS usage_aggregates`);
    await runner.query(`DROP TABLE IF EXISTS usage_events`);
    await runner.query(`DROP TABLE IF EXISTS usage_meters`);
  }
}
