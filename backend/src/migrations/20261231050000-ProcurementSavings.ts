import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Procurement Savings & Cost Avoidance Management.
 *
 * Tables:
 *   procurement_savings_initiatives      - savings projects / initiatives
 *   procurement_savings_realizations     - realized savings entries
 *   procurement_should_cost_studies      - should-cost analyses
 */
export class ProcurementSavings20261231050000 implements MigrationInterface {
  name = 'ProcurementSavings20261231050000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS procurement_savings_initiatives (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(60) NOT NULL,
        title VARCHAR(250) NOT NULL,
        description TEXT,
        category VARCHAR(40) NOT NULL DEFAULT 'cost_reduction'
          CHECK (category IN ('cost_reduction','cost_avoidance','price_reduction','process_improvement','demand_management','specification_change','supplier_consolidation','should_cost','negotiation','other')),
        status VARCHAR(20) NOT NULL DEFAULT 'identified'
          CHECK (status IN ('identified','validated','approved','in_progress','realized','verified','on_hold','cancelled')),
        savings_type VARCHAR(20) NOT NULL DEFAULT 'hard'
          CHECK (savings_type IN ('hard','soft','cost_avoidance')),
        priority VARCHAR(10) NOT NULL DEFAULT 'medium'
          CHECK (priority IN ('low','medium','high','critical')),
        baseline_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        target_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        realized_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        verified_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        start_date DATE,
        target_date DATE,
        realized_date DATE,
        spend_category VARCHAR(120) NOT NULL DEFAULT '',
        supplier_name VARCHAR(200) NOT NULL DEFAULT '',
        department VARCHAR(120) NOT NULL DEFAULT '',
        annualized BOOLEAN NOT NULL DEFAULT FALSE,
        recurrence VARCHAR(20) NOT NULL DEFAULT 'one_time'
          CHECK (recurrence IN ('one_time','recurring','annual')),
        owner_id VARCHAR(100),
        owner_name VARCHAR(200) NOT NULL DEFAULT '',
        notes TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_ps_init_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ps_init_org ON procurement_savings_initiatives(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ps_init_org_status ON procurement_savings_initiatives(organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ps_init_org_category ON procurement_savings_initiatives(organization_id, category)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ps_init_org_owner ON procurement_savings_initiatives(organization_id, owner_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS procurement_savings_realizations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        initiative_id UUID NOT NULL REFERENCES procurement_savings_initiatives(id) ON DELETE CASCADE,
        realization_date DATE NOT NULL,
        amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        description TEXT,
        evidence TEXT,
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','verified','rejected')),
        verified_by VARCHAR(100),
        verified_by_name VARCHAR(200) NOT NULL DEFAULT '',
        verified_at TIMESTAMPTZ,
        verification_notes TEXT,
        created_by VARCHAR(100),
        created_by_name VARCHAR(200) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_psr_org ON procurement_savings_realizations(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_psr_org_initiative ON procurement_savings_realizations(organization_id, initiative_id, realization_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_psr_org_status ON procurement_savings_realizations(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS procurement_should_cost_studies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        study_code VARCHAR(60) NOT NULL,
        title VARCHAR(250) NOT NULL,
        product_name VARCHAR(200) NOT NULL DEFAULT '',
        sku VARCHAR(120) NOT NULL DEFAULT '',
        target_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
        should_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
        actual_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
        variance NUMERIC(18,4) NOT NULL DEFAULT 0,
        variance_pct NUMERIC(8,2) NOT NULL DEFAULT 0,
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        components JSONB NOT NULL DEFAULT '[]'::jsonb,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','reviewed','approved','archived')),
        owner_id VARCHAR(100),
        owner_name VARCHAR(200) NOT NULL DEFAULT '',
        notes TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_pscs_code UNIQUE (organization_id, study_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pscs_org ON procurement_should_cost_studies(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pscs_org_status ON procurement_should_cost_studies(organization_id, status, created_at)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS procurement_should_cost_studies`);
    await runner.query(`DROP TABLE IF EXISTS procurement_savings_realizations`);
    await runner.query(`DROP TABLE IF EXISTS procurement_savings_initiatives`);
  }
}
