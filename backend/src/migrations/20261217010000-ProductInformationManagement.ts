import { MigrationInterface, QueryRunner } from 'typeorm';

/** Governed product attributes, records, translations, channels and export runs. */
export class ProductInformationManagement20261217010000 implements MigrationInterface {
  name = 'ProductInformationManagement20261217010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pim_attribute_definitions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        code varchar(80) NOT NULL,
        name varchar(200) NOT NULL,
        data_type varchar(20) NOT NULL DEFAULT 'text'
          CHECK (data_type IN ('text','number','boolean','enum','date','url')),
        required boolean NOT NULL DEFAULT false,
        unit varchar(30) NOT NULL DEFAULT '',
        allowed_values jsonb,
        validation_regex varchar(240) NOT NULL DEFAULT '',
        min_value numeric(18,4),
        max_value numeric(18,4),
        status varchar(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_pim_attribute_code ON pim_attribute_definitions (organization_id, code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pim_attribute_org_status ON pim_attribute_definitions (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pim_product_records (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        sku varchar(120) NOT NULL,
        title varchar(300) NOT NULL,
        description text NOT NULL DEFAULT '',
        brand varchar(160) NOT NULL DEFAULT '',
        category_code varchar(120) NOT NULL DEFAULT '',
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','in_review','approved','published','archived')),
        attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
        variants jsonb NOT NULL DEFAULT '[]'::jsonb,
        completeness_score numeric(5,2) NOT NULL DEFAULT 0
          CHECK (completeness_score >= 0 AND completeness_score <= 100),
        quality_grade varchar(2) NOT NULL DEFAULT 'F',
        currency varchar(3) NOT NULL DEFAULT 'INR',
        base_price numeric(18,2) NOT NULL DEFAULT 0 CHECK (base_price >= 0),
        media_count integer NOT NULL DEFAULT 0 CHECK (media_count >= 0),
        approved_by uuid,
        approved_at timestamp without time zone,
        published_at timestamp without time zone,
        notes text NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_pim_product_sku ON pim_product_records (organization_id, sku)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pim_product_org_status ON pim_product_records (organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pim_product_category ON pim_product_records (organization_id, category_code)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pim_channels (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        code varchar(80) NOT NULL,
        name varchar(200) NOT NULL,
        channel_type varchar(20) NOT NULL DEFAULT 'marketplace'
          CHECK (channel_type IN ('marketplace','ecommerce','dealer','internal','export')),
        field_mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
        required_attributes jsonb NOT NULL DEFAULT '[]'::jsonb,
        locale varchar(10) NOT NULL DEFAULT 'en',
        status varchar(12) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused')),
        notes text NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_pim_channel_code ON pim_channels (organization_id, code)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pim_translations (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        product_id uuid NOT NULL REFERENCES pim_product_records(id) ON DELETE CASCADE,
        locale varchar(10) NOT NULL,
        title varchar(300) NOT NULL,
        description text NOT NULL DEFAULT '',
        status varchar(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved')),
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_pim_translation ON pim_translations (organization_id, product_id, locale)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pim_syndication_runs (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        run_number varchar(40) NOT NULL,
        channel_id uuid NOT NULL REFERENCES pim_channels(id) ON DELETE CASCADE,
        product_count integer NOT NULL DEFAULT 0,
        succeeded_count integer NOT NULL DEFAULT 0,
        failed_count integer NOT NULL DEFAULT 0,
        status varchar(16) NOT NULL DEFAULT 'running' CHECK (status IN ('running','completed','failed')),
        errors jsonb NOT NULL DEFAULT '[]'::jsonb,
        payloads jsonb NOT NULL DEFAULT '[]'::jsonb,
        created_by uuid,
        finished_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_pim_run_number ON pim_syndication_runs (organization_id, run_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pim_run_channel ON pim_syndication_runs (organization_id, channel_id, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pim_change_logs (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        product_id uuid NOT NULL REFERENCES pim_product_records(id) ON DELETE CASCADE,
        action varchar(40) NOT NULL,
        field varchar(80) NOT NULL,
        old_value text,
        new_value text,
        actor_user_id uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_pim_change_product ON pim_change_logs (organization_id, product_id, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'pim_change_logs',
      'pim_syndication_runs',
      'pim_translations',
      'pim_channels',
      'pim_product_records',
      'pim_attribute_definitions',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
