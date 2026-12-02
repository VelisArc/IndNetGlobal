import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Packaging Engineering & Regulatory Compliance.
 *
 * Tables:
 *   pk_specs        - packaging specifications (draft → active lifecycle)
 *   pk_materials    - packaging substrates with EPR / recyclability data
 *   pk_rules        - regulation obligations evaluated against specifications
 *   pk_tests        - distribution (ISTA) test runs against a specification
 *   pk_approvals    - artwork / label approvals per market
 *   pk_changes      - engineering change requests with cost/weight deltas
 */
export class PackagingCompliance20261231110000 implements MigrationInterface {
  name = 'PackagingCompliance20261231110000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pk_specs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        spec_code VARCHAR(40) NOT NULL,
        parent_spec_id UUID REFERENCES pk_specs(id) ON DELETE SET NULL,
        product_id UUID,
        product_name VARCHAR(200) NOT NULL DEFAULT '',
        product_category VARCHAR(120) NOT NULL DEFAULT '',
        sku VARCHAR(120) NOT NULL DEFAULT '',
        level VARCHAR(16) NOT NULL DEFAULT 'primary'
          CHECK (level IN ('primary','secondary','tertiary','unit_load')),
        material_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        markets TEXT NOT NULL DEFAULT '',
        evidence_codes TEXT NOT NULL DEFAULT '',
        length_mm NUMERIC(12,2) NOT NULL DEFAULT 0,
        width_mm NUMERIC(12,2) NOT NULL DEFAULT 0,
        height_mm NUMERIC(12,2) NOT NULL DEFAULT 0,
        net_weight_g NUMERIC(14,3) NOT NULL DEFAULT 0,
        gross_weight_g NUMERIC(14,3) NOT NULL DEFAULT 0,
        cost_per_unit NUMERIC(18,4) NOT NULL DEFAULT 0,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        units_per_case INTEGER NOT NULL DEFAULT 0,
        cases_per_pallet INTEGER NOT NULL DEFAULT 0,
        food_contact BOOLEAN NOT NULL DEFAULT FALSE,
        child_resistant BOOLEAN NOT NULL DEFAULT FALSE,
        recycled_content_target_pct NUMERIC(5,2) NOT NULL DEFAULT 0
          CHECK (recycled_content_target_pct >= 0 AND recycled_content_target_pct <= 100),
        status VARCHAR(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','review','approved','active','obsolete')),
        version INTEGER NOT NULL DEFAULT 1,
        notes TEXT NOT NULL DEFAULT '',
        effective_date DATE,
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_pk_spec_code UNIQUE (organization_id, spec_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pk_specs_org ON pk_specs(organization_id)`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pk_specs_org_status ON pk_specs(organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pk_specs_org_product ON pk_specs(organization_id, product_id, level)`,
    );
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pk_specs_org_parent ON pk_specs(organization_id, parent_spec_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pk_materials (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        material_code VARCHAR(60) NOT NULL,
        name VARCHAR(200) NOT NULL,
        category VARCHAR(20) NOT NULL DEFAULT 'corrugated'
          CHECK (category IN ('paper','corrugated','plastic','glass','metal','foam','wood','composite','bioplastic')),
        recycled_content_pct NUMERIC(5,2) NOT NULL DEFAULT 0
          CHECK (recycled_content_pct >= 0 AND recycled_content_pct <= 100),
        recyclable BOOLEAN NOT NULL DEFAULT FALSE,
        food_contact_grade BOOLEAN NOT NULL DEFAULT FALSE,
        density_g_cm3 NUMERIC(10,4) NOT NULL DEFAULT 0,
        emission_factor_kg_co2e_per_kg NUMERIC(10,4) NOT NULL DEFAULT 0,
        disposal_epr_category VARCHAR(4) NOT NULL DEFAULT 'none'
          CHECK (disposal_epr_category IN ('A','B','C','D','none')),
        disposal_fee_per_tonne NUMERIC(12,2) NOT NULL DEFAULT 0,
        supplier VARCHAR(200) NOT NULL DEFAULT '',
        certifications TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_pk_material_code UNIQUE (organization_id, material_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pk_materials_org ON pk_materials(organization_id)`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pk_materials_org_category ON pk_materials(organization_id, category, created_at)`,
    );
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pk_materials_org_supplier ON pk_materials(organization_id, supplier)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pk_rules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        rule_code VARCHAR(60) NOT NULL,
        regulation VARCHAR(32) NOT NULL
          CHECK (regulation IN ('FDA_food_contact','EU_1935_2004','REACH','RoHS','Prop65','FSC','EPR','PPWR','ISTA','GMP','child_resistant')),
        jurisdiction VARCHAR(80) NOT NULL DEFAULT '',
        product_category VARCHAR(120) NOT NULL DEFAULT '*',
        market VARCHAR(80) NOT NULL DEFAULT '*',
        requirement TEXT NOT NULL DEFAULT '',
        mandatory BOOLEAN NOT NULL DEFAULT FALSE,
        evidence_required BOOLEAN NOT NULL DEFAULT FALSE,
        effective_from DATE,
        status VARCHAR(12) NOT NULL DEFAULT 'active'
          CHECK (status IN ('draft','active','retired')),
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_pk_rule_code UNIQUE (organization_id, rule_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pk_rules_org ON pk_rules(organization_id)`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pk_rules_org_status ON pk_rules(organization_id, status, regulation)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pk_rules_org_market ON pk_rules(organization_id, jurisdiction, product_category, market)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pk_tests (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        test_number VARCHAR(40) NOT NULL,
        spec_id UUID NOT NULL REFERENCES pk_specs(id) ON DELETE CASCADE,
        test_type VARCHAR(20) NOT NULL DEFAULT 'ista_3a'
          CHECK (test_type IN ('ista_3a','ista_6_fedex','ista_1a','drop','vibration','compression','water_resistance','temperature')),
        standard VARCHAR(120) NOT NULL DEFAULT '',
        test_date DATE NOT NULL,
        result VARCHAR(12) NOT NULL DEFAULT 'pass'
          CHECK (result IN ('pass','fail','conditional')),
        measured_value NUMERIC(14,4) NOT NULL DEFAULT 0,
        threshold NUMERIC(14,4) NOT NULL DEFAULT 0,
        unit VARCHAR(20) NOT NULL DEFAULT '',
        lab VARCHAR(200) NOT NULL DEFAULT '',
        technician VARCHAR(200) NOT NULL DEFAULT '',
        retest_of UUID REFERENCES pk_tests(id) ON DELETE SET NULL,
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_pk_test_number UNIQUE (organization_id, test_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pk_tests_org ON pk_tests(organization_id)`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pk_tests_org_spec ON pk_tests(organization_id, spec_id, test_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pk_tests_org_result ON pk_tests(organization_id, result, test_type)`,
    );
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pk_tests_org_retest ON pk_tests(organization_id, retest_of)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pk_approvals (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        approval_number VARCHAR(40) NOT NULL,
        spec_id UUID NOT NULL REFERENCES pk_specs(id) ON DELETE CASCADE,
        artwork_version VARCHAR(40) NOT NULL DEFAULT '',
        market VARCHAR(80) NOT NULL DEFAULT '',
        regulations TEXT NOT NULL DEFAULT '',
        approver_role VARCHAR(16) NOT NULL DEFAULT 'regulatory'
          CHECK (approver_role IN ('marketing','regulatory','legal','production')),
        approver_id VARCHAR(100),
        approver_name VARCHAR(200) NOT NULL DEFAULT '',
        decision VARCHAR(12) NOT NULL DEFAULT 'pending'
          CHECK (decision IN ('approved','rejected','pending')),
        comments TEXT NOT NULL DEFAULT '',
        effective_date DATE,
        decided_at DATE,
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_pk_approval_number UNIQUE (organization_id, approval_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pk_approvals_org ON pk_approvals(organization_id)`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pk_approvals_org_spec ON pk_approvals(organization_id, spec_id, market)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pk_approvals_org_decision ON pk_approvals(organization_id, decision, approver_role)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pk_changes (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        change_number VARCHAR(40) NOT NULL,
        spec_id UUID NOT NULL REFERENCES pk_specs(id) ON DELETE CASCADE,
        title VARCHAR(200) NOT NULL DEFAULT '',
        change_reason VARCHAR(20) NOT NULL DEFAULT 'cost_reduction'
          CHECK (change_reason IN ('cost_reduction','sustainability','supplier_switch','regulatory','design_change','damage_reduction')),
        cost_delta NUMERIC(18,4) NOT NULL DEFAULT 0,
        weight_delta NUMERIC(14,3) NOT NULL DEFAULT 0,
        recyclability_delta NUMERIC(5,2) NOT NULL DEFAULT 0,
        approval_state VARCHAR(16) NOT NULL DEFAULT 'draft'
          CHECK (approval_state IN ('draft','submitted','approved','rejected','activated','rolled_back')),
        effective_date DATE,
        rollback_plan TEXT NOT NULL DEFAULT '',
        decided_by_name VARCHAR(200) NOT NULL DEFAULT '',
        decided_at DATE,
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_pk_change_number UNIQUE (organization_id, change_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pk_changes_org ON pk_changes(organization_id)`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pk_changes_org_spec ON pk_changes(organization_id, spec_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pk_changes_org_state ON pk_changes(organization_id, approval_state, change_reason)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS pk_changes`);
    await runner.query(`DROP TABLE IF EXISTS pk_approvals`);
    await runner.query(`DROP TABLE IF EXISTS pk_tests`);
    await runner.query(`DROP TABLE IF EXISTS pk_rules`);
    await runner.query(`DROP TABLE IF EXISTS pk_materials`);
    await runner.query(`DROP TABLE IF EXISTS pk_specs`);
  }
}