import { MigrationInterface, QueryRunner } from 'typeorm';

export class CarbonAccounting20261209040000 implements MigrationInterface {
  name = 'CarbonAccounting20261209040000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`
      CREATE TABLE IF NOT EXISTS carbon_footprints (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        period_start date NOT NULL,
        period_end date NOT NULL,
        entries jsonb DEFAULT '[]'::jsonb,
        summary jsonb DEFAULT '{}'::jsonb,
        entry_count int DEFAULT 0,
        calculated_by uuid,
        calculated_at timestamp without time zone,
        metadata jsonb DEFAULT '{}'::jsonb,
        version int DEFAULT 1,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_carbon_footprints_org_period
        ON carbon_footprints (organization_id, period_start, period_end);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_carbon_footprints_org_period
        ON carbon_footprints (organization_id, period_start, period_end);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_carbon_footprints_org_created
        ON carbon_footprints (organization_id, created_at);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS carbon_targets (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(200) NOT NULL,
        description text DEFAULT '',
        type varchar(40) NOT NULL,
        status varchar(24) DEFAULT 'draft',
        scope varchar(20),
        category varchar(20),
        baseline jsonb DEFAULT '{}'::jsonb,
        target jsonb DEFAULT '{}'::jsonb,
        milestones jsonb DEFAULT '[]'::jsonb,
        progress jsonb DEFAULT '{}'::jsonb,
        start_date date,
        target_date date,
        achieved_at timestamp without time zone,
        milestone_count int DEFAULT 0,
        achieved_milestone_count int DEFAULT 0,
        created_by uuid,
        version int DEFAULT 1,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_carbon_targets_org_name
        ON carbon_targets (organization_id, name);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_carbon_targets_org_status
        ON carbon_targets (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_carbon_targets_org_type
        ON carbon_targets (organization_id, type, status);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS carbon_credits (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        credit_id varchar(100) NOT NULL,
        name varchar(200) NOT NULL,
        description text DEFAULT '',
        type varchar(40) NOT NULL,
        status varchar(24) DEFAULT 'issued',
        project jsonb DEFAULT '{}'::jsonb,
        quantity int DEFAULT 0,
        available_quantity int DEFAULT 0,
        retired_quantity int DEFAULT 0,
        currency varchar(10) DEFAULT 'INR',
        transactions jsonb DEFAULT '[]'::jsonb,
        registry_url text DEFAULT '',
        certificate_serial varchar(100),
        issue_date date,
        expiry_date date,
        metadata jsonb DEFAULT '{}'::jsonb,
        transaction_count int DEFAULT 0,
        last_transaction_at timestamp without time zone,
        created_by uuid,
        version int DEFAULT 1,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_carbon_credits_org_credit_id
        ON carbon_credits (organization_id, credit_id);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_carbon_credits_org_status
        ON carbon_credits (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_carbon_credits_org_type
        ON carbon_credits (organization_id, type, status);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS offset_listings (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        title varchar(200) NOT NULL,
        description text DEFAULT '',
        type varchar(40) NOT NULL,
        status varchar(24) DEFAULT 'draft',
        credit_type varchar(40),
        project jsonb DEFAULT '{}'::jsonb,
        total_quantity int DEFAULT 0,
        available_quantity int DEFAULT 0,
        sold_quantity int DEFAULT 0,
        pricing jsonb DEFAULT '{}'::jsonb,
        location jsonb DEFAULT '{}'::jsonb,
        vintage_year int,
        expiry_date date,
        certifications jsonb DEFAULT '{}'::jsonb,
        documentation_url text DEFAULT '',
        published_at timestamp without time zone,
        view_count int DEFAULT 0,
        inquiry_count int DEFAULT 0,
        created_by uuid,
        version int DEFAULT 1,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_offset_listings_org_status
        ON offset_listings (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_offset_listings_org_type
        ON offset_listings (organization_id, type, status);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_offset_listings_status_price
        ON offset_listings (status, (pricing->>'price_per_unit')::numeric);
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS offset_listings`);
    await runner.query(`DROP TABLE IF EXISTS carbon_credits`);
    await runner.query(`DROP TABLE IF EXISTS carbon_targets`);
    await runner.query(`DROP TABLE IF EXISTS carbon_footprints`);
  }
}
