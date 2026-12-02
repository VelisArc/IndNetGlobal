import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kitting: bundle definitions, bills of material, assembly orders with
 * resolved lines, and an append-only kit event timeline. Additive only.
 */
export class Kitting20261218010000 implements MigrationInterface {
  name = 'Kitting20261218010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS kits (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        code varchar(40) NOT NULL,
        name varchar(200) NOT NULL,
        description text NOT NULL DEFAULT '',
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','inactive')),
        pricing_mode varchar(20) NOT NULL DEFAULT 'sum_components'
          CHECK (pricing_mode IN ('fixed','sum_components','discount_pct')),
        fixed_price numeric(18,2) NOT NULL DEFAULT 0 CHECK (fixed_price >= 0),
        discount_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount_pct >= 0 AND discount_pct <= 100),
        currency varchar(3) NOT NULL DEFAULT 'INR',
        uom varchar(120) NOT NULL DEFAULT 'EA',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_kit_code ON kits (organization_id, code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_kit_org_status ON kits (organization_id, status, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS kit_components (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        kit_id uuid NOT NULL,
        component_sku varchar(120) NOT NULL,
        component_name varchar(240) NOT NULL DEFAULT '',
        quantity numeric(18,4) NOT NULL CHECK (quantity > 0),
        wastage_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (wastage_pct >= 0 AND wastage_pct <= 100),
        optional boolean NOT NULL DEFAULT false,
        unit_cost numeric(18,4) NOT NULL DEFAULT 0,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_kit_component_sku ON kit_components (organization_id, kit_id, component_sku)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_kit_component_kit ON kit_components (organization_id, kit_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS kit_assembly_orders (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        order_number varchar(40) NOT NULL,
        kit_id uuid NOT NULL,
        kit_code varchar(40) NOT NULL DEFAULT '',
        quantity numeric(18,4) NOT NULL CHECK (quantity > 0),
        feasible_qty numeric(18,4) NOT NULL DEFAULT 0 CHECK (feasible_qty >= 0),
        shortfall_qty numeric(18,4) NOT NULL DEFAULT 0 CHECK (shortfall_qty >= 0),
        unit_cost numeric(18,2) NOT NULL DEFAULT 0,
        total_cost numeric(18,2) NOT NULL DEFAULT 0,
        currency varchar(3) NOT NULL DEFAULT 'INR',
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','in_progress','completed','cancelled')),
        completed_at date,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_assembly_number ON kit_assembly_orders (organization_id, order_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_assembly_org_status ON kit_assembly_orders (organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_assembly_kit ON kit_assembly_orders (organization_id, kit_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS kit_assembly_lines (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        order_id uuid NOT NULL,
        component_sku varchar(120) NOT NULL,
        component_name varchar(240) NOT NULL DEFAULT '',
        required_qty numeric(18,4) NOT NULL DEFAULT 0,
        available_qty numeric(18,4) NOT NULL DEFAULT 0,
        shortfall_qty numeric(18,4) NOT NULL DEFAULT 0,
        unit_cost numeric(18,4) NOT NULL DEFAULT 0,
        line_cost numeric(18,2) NOT NULL DEFAULT 0,
        optional boolean NOT NULL DEFAULT false,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_assembly_line_order ON kit_assembly_lines (organization_id, order_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS kit_events (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        kit_id uuid NOT NULL,
        event_type varchar(24) NOT NULL
          CHECK (event_type IN ('created','activated','component_added','component_removed','pricing_updated','assembly_created','assembly_started','assembly_completed','assembly_cancelled')),
        summary varchar(240) NOT NULL DEFAULT '',
        detail text NOT NULL DEFAULT '',
        actor_id uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_kit_event_kit ON kit_events (organization_id, kit_id, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'kit_events',
      'kit_assembly_lines',
      'kit_assembly_orders',
      'kit_components',
      'kits',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
