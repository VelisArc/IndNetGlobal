import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bill of Materials, Kitting & Assembly.
 *
 * Tables:
 *   bom_headers                - governed BOM headers with yield
 *   bom_lines                  - component lines with wastage and cost
 *   bom_kits                   - kit definitions bound to a BOM
 *   bom_assembly_orders        - assembly work orders
 *   bom_component_consumptions - planned/issued component requirements
 *   bom_events                 - append-only entity timeline
 */
export class BillOfMaterials20261218020000 implements MigrationInterface {
  name = 'BillOfMaterials20261218020000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bom_headers (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        bom_number VARCHAR(60) NOT NULL,
        product_sku VARCHAR(100) NOT NULL,
        product_name VARCHAR(250) NOT NULL,
        version VARCHAR(20) NOT NULL DEFAULT '1.0',
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','obsolete')),
        uom VARCHAR(20) NOT NULL DEFAULT 'EA',
        yield_pct NUMERIC(6,2) NOT NULL DEFAULT 100 CHECK (yield_pct > 0),
        effective_from DATE,
        effective_to DATE,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_bom_number UNIQUE (organization_id, bom_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bom_header_org_sku ON bom_headers(organization_id, product_sku)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bom_header_org_status ON bom_headers(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bom_lines (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        bom_id UUID NOT NULL,
        line_number INTEGER NOT NULL DEFAULT 1,
        component_sku VARCHAR(100) NOT NULL,
        component_name VARCHAR(250) NOT NULL,
        quantity NUMERIC(14,4) NOT NULL CHECK (quantity > 0),
        uom VARCHAR(20) NOT NULL DEFAULT 'EA',
        wastage_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
        is_critical BOOLEAN NOT NULL DEFAULT FALSE,
        lead_time_days INTEGER NOT NULL DEFAULT 0,
        unit_cost NUMERIC(15,2) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bom_line_org_bom ON bom_lines(organization_id, bom_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bom_line_org_sku ON bom_lines(organization_id, component_sku)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bom_kits (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        kit_code VARCHAR(60) NOT NULL,
        kit_name VARCHAR(250) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','retired')),
        pack_size INTEGER NOT NULL DEFAULT 1 CHECK (pack_size > 0),
        bom_id UUID,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_bom_kit_code UNIQUE (organization_id, kit_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bom_kit_org ON bom_kits(organization_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bom_assembly_orders (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        order_number VARCHAR(60) NOT NULL,
        bom_id UUID NOT NULL,
        kit_id UUID,
        quantity_to_build NUMERIC(14,3) NOT NULL CHECK (quantity_to_build > 0),
        unit VARCHAR(20) NOT NULL DEFAULT 'EA',
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','released','in_progress','completed','scrapped','cancelled')),
        warehouse_code VARCHAR(60),
        scheduled_date DATE,
        started_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        produced_quantity NUMERIC(14,3) NOT NULL DEFAULT 0,
        scrapped_quantity NUMERIC(14,3) NOT NULL DEFAULT 0,
        yield_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_bom_order_number UNIQUE (organization_id, order_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bom_order_org_status ON bom_assembly_orders(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bom_order_org_bom ON bom_assembly_orders(organization_id, bom_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bom_component_consumptions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        assembly_order_id UUID NOT NULL,
        bom_line_id UUID,
        component_sku VARCHAR(100) NOT NULL,
        required_quantity NUMERIC(14,4) NOT NULL DEFAULT 0,
        consumed_quantity NUMERIC(14,4) NOT NULL DEFAULT 0,
        shortfall_quantity NUMERIC(14,4) NOT NULL DEFAULT 0,
        unit_cost NUMERIC(15,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'planned'
          CHECK (status IN ('planned','issued','short')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bom_consumption_org_order ON bom_component_consumptions(organization_id, assembly_order_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bom_consumption_org_sku ON bom_component_consumptions(organization_id, component_sku)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS bom_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        entity_type VARCHAR(40) NOT NULL,
        entity_id UUID NOT NULL,
        event_type VARCHAR(60) NOT NULL,
        actor_id VARCHAR(100),
        description TEXT,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_bom_event_org_entity ON bom_events(organization_id, entity_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS bom_events`);
    await runner.query(`DROP TABLE IF EXISTS bom_component_consumptions`);
    await runner.query(`DROP TABLE IF EXISTS bom_assembly_orders`);
    await runner.query(`DROP TABLE IF EXISTS bom_kits`);
    await runner.query(`DROP TABLE IF EXISTS bom_lines`);
    await runner.query(`DROP TABLE IF EXISTS bom_headers`);
  }
}
