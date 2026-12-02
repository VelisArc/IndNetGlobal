import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Product Lifecycle Management: versioned multi-level BOMs, cost history and
 * engineering change control. Additive only; no existing table is altered.
 */
export class ProductLifecycleEngineeringChange20261203080000
  implements MigrationInterface
{
  name = 'ProductLifecycleEngineeringChange20261203080000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS plm_product_revisions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        revision_number VARCHAR(30) NOT NULL,
        product_name VARCHAR(300) NOT NULL,
        sku VARCHAR(120) NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','approved','released','obsolete')),
        blueprint_id UUID,
        parent_revision_id UUID,
        effective_from DATE,
        effective_to DATE,
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        material_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
        labor_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
        overhead_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
        total_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
        cost_source VARCHAR(30) NOT NULL DEFAULT 'none',
        cost_computed_at TIMESTAMPTZ,
        change_summary TEXT NOT NULL DEFAULT '',
        released_at TIMESTAMPTZ,
        created_by UUID,
        created_by_name VARCHAR(200) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_plm_revision_code ON plm_product_revisions(organization_id, sku, revision_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_plm_revision_org_status ON plm_product_revisions(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_plm_revision_parent ON plm_product_revisions(organization_id, parent_revision_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS plm_bom_lines (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        parent_revision_id UUID NOT NULL,
        child_revision_id UUID,
        child_sku VARCHAR(120) NOT NULL DEFAULT '',
        component_name VARCHAR(300) NOT NULL,
        quantity NUMERIC(14,4) NOT NULL DEFAULT 1 CHECK (quantity > 0),
        unit VARCHAR(30) NOT NULL DEFAULT 'pcs',
        scrap_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
        reference_designators VARCHAR(300) NOT NULL DEFAULT '',
        make_or_buy VARCHAR(10) NOT NULL DEFAULT 'buy' CHECK (make_or_buy IN ('make','buy')),
        position INTEGER NOT NULL DEFAULT 0,
        effective_from DATE,
        effective_to DATE,
        unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
        extended_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
        cost_source VARCHAR(30) NOT NULL DEFAULT 'none',
        source_bom_item_id UUID,
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_plm_line_parent ON plm_bom_lines(organization_id, parent_revision_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_plm_line_child_revision ON plm_bom_lines(organization_id, child_revision_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_plm_line_child_sku ON plm_bom_lines(organization_id, child_sku)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS plm_engineering_change_orders (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        eco_number VARCHAR(50) NOT NULL,
        title VARCHAR(300) NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','review','approved','in_progress','completed','rejected','cancelled')),
        priority VARCHAR(10) NOT NULL DEFAULT 'medium'
          CHECK (priority IN ('critical','high','medium','low')),
        target_revision_id UUID,
        impact TEXT NOT NULL DEFAULT '',
        requested_by UUID,
        requested_by_name VARCHAR(200) NOT NULL DEFAULT '',
        assignee_name VARCHAR(200) NOT NULL DEFAULT '',
        approved_by_name VARCHAR(200) NOT NULL DEFAULT '',
        approved_at TIMESTAMPTZ,
        applied_at TIMESTAMPTZ,
        due_date DATE,
        actions_count INTEGER NOT NULL DEFAULT 0,
        actions_done INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_plm_eco_number ON plm_engineering_change_orders(organization_id, eco_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_plm_eco_org_status ON plm_engineering_change_orders(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_plm_eco_target ON plm_engineering_change_orders(organization_id, target_revision_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS plm_eco_actions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        eco_id UUID NOT NULL,
        action_type VARCHAR(30) NOT NULL
          CHECK (action_type IN ('add_line','update_line','remove_line','replace_part','set_cost','set_scrap','release_revision','custom')),
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','in_progress','done','skipped','blocked')),
        target_line_id UUID,
        target_revision_id UUID,
        payload TEXT NOT NULL DEFAULT '{}',
        owner_name VARCHAR(200) NOT NULL DEFAULT '',
        due_date DATE,
        notes TEXT NOT NULL DEFAULT '',
        result TEXT NOT NULL DEFAULT '',
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_plm_eco_action_eco ON plm_eco_actions(organization_id, eco_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS plm_cost_snapshots (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        revision_id UUID NOT NULL,
        material_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
        labor_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
        overhead_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
        total_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
        unit_count INTEGER NOT NULL DEFAULT 1,
        component_count INTEGER NOT NULL DEFAULT 0,
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        source VARCHAR(30) NOT NULL DEFAULT 'none',
        priced_lines INTEGER NOT NULL DEFAULT 0,
        lines TEXT NOT NULL DEFAULT '[]',
        note VARCHAR(500) NOT NULL DEFAULT '',
        computed_by_name VARCHAR(200) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_plm_cost_revision ON plm_cost_snapshots(organization_id, revision_id, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS plm_cost_snapshots`);
    await runner.query(`DROP TABLE IF EXISTS plm_eco_actions`);
    await runner.query(`DROP TABLE IF EXISTS plm_engineering_change_orders`);
    await runner.query(`DROP TABLE IF EXISTS plm_bom_lines`);
    await runner.query(`DROP TABLE IF EXISTS plm_product_revisions`);
  }
}
