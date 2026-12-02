import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Foreign-Trade Zone & Duty Drawback Management.
 *
 * Tables:
 *   fz_sites        - activated FTZ sites / subzones
 *   fz_admissions   - customs movements across the zone boundary
 *   fz_inventory    - per (site, hts_code) balances with duty decomposition
 *   db_claims       - CBP drawback claims (19 USC 1313)
 *   db_lines        - exported shipments inside a drawback claim
 *   db_rates        - effective drawback rates per HTS code
 */
export class FtzDrawback20261231090000 implements MigrationInterface {
  name = 'FtzDrawback20261231090000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fz_sites (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        zone_number VARCHAR(20) NOT NULL,
        site_code VARCHAR(40) NOT NULL,
        site_name VARCHAR(200) NOT NULL,
        address VARCHAR(240) NOT NULL DEFAULT '',
        activated_date DATE,
        status VARCHAR(12) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','suspended','closed')),
        bonded_warehouse BOOLEAN NOT NULL DEFAULT FALSE,
        annual_throughput NUMERIC(18,2) NOT NULL DEFAULT 0,
        currency VARCHAR(3) NOT NULL DEFAULT 'USD',
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_fz_site_zone_number UNIQUE (organization_id, zone_number),
        CONSTRAINT uq_fz_site_code UNIQUE (organization_id, site_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fz_site_org ON fz_sites(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fz_site_org_status ON fz_sites(organization_id, status, created_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fz_admissions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        site_id UUID NOT NULL REFERENCES fz_sites(id) ON DELETE CASCADE,
        admission_number VARCHAR(40) NOT NULL,
        entry_type VARCHAR(12) NOT NULL
          CHECK (entry_type IN ('admission','removal','transfer','scrap','export')),
        entry_number VARCHAR(60) NOT NULL DEFAULT '',
        entry_date DATE NOT NULL,
        hts_code VARCHAR(20) NOT NULL,
        hts_description VARCHAR(240) NOT NULL DEFAULT '',
        quantity NUMERIC(18,4) NOT NULL DEFAULT 0,
        unit_value NUMERIC(18,2) NOT NULL DEFAULT 0,
        entered_value NUMERIC(18,2) NOT NULL DEFAULT 0,
        duty_rate_pct NUMERIC(8,4) NOT NULL DEFAULT 0,
        inventory_status VARCHAR(24) NOT NULL DEFAULT 'nonprivileged_foreign'
          CHECK (inventory_status IN ('privileged_foreign','nonprivileged_foreign','domestic','zone_restricted')),
        status VARCHAR(12) NOT NULL DEFAULT 'admitted'
          CHECK (status IN ('admitted','in_zone','removed','exported','scrapped')),
        removed_quantity NUMERIC(18,4) NOT NULL DEFAULT 0,
        removed_value NUMERIC(18,2) NOT NULL DEFAULT 0,
        removal_date DATE,
        removal_duty_rate_pct NUMERIC(8,4) NOT NULL DEFAULT 0,
        duty_deferred NUMERIC(18,2) NOT NULL DEFAULT 0,
        duty_paid NUMERIC(18,2) NOT NULL DEFAULT 0,
        duty_saved NUMERIC(18,2) NOT NULL DEFAULT 0,
        inverted_tariff_benefit NUMERIC(18,2) NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_fz_admission_values
          CHECK (quantity >= 0 AND unit_value >= 0 AND entered_value >= 0 AND removed_quantity >= 0 AND removed_value >= 0),
        CONSTRAINT chk_fz_admission_duty
          CHECK (duty_rate_pct >= 0 AND removal_duty_rate_pct >= 0 AND duty_deferred >= 0 AND duty_paid >= 0 AND duty_saved >= 0),
        CONSTRAINT uq_fz_admission_number UNIQUE (organization_id, admission_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fz_admission_org ON fz_admissions(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fz_admission_org_status ON fz_admissions(organization_id, status, entry_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fz_admission_org_site ON fz_admissions(organization_id, site_id, entry_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fz_admission_org_hts ON fz_admissions(organization_id, hts_code, entry_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fz_inventory (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        site_id UUID NOT NULL REFERENCES fz_sites(id) ON DELETE CASCADE,
        hts_code VARCHAR(20) NOT NULL,
        hts_description VARCHAR(240) NOT NULL DEFAULT '',
        admitted_quantity NUMERIC(18,4) NOT NULL DEFAULT 0,
        admitted_value NUMERIC(18,2) NOT NULL DEFAULT 0,
        removed_quantity NUMERIC(18,4) NOT NULL DEFAULT 0,
        removed_value NUMERIC(18,2) NOT NULL DEFAULT 0,
        exported_quantity NUMERIC(18,4) NOT NULL DEFAULT 0,
        exported_value NUMERIC(18,2) NOT NULL DEFAULT 0,
        scrapped_quantity NUMERIC(18,4) NOT NULL DEFAULT 0,
        scrapped_value NUMERIC(18,2) NOT NULL DEFAULT 0,
        in_zone_quantity NUMERIC(18,4) NOT NULL DEFAULT 0,
        in_zone_value NUMERIC(18,2) NOT NULL DEFAULT 0,
        weighted_average_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
        duty_deferred NUMERIC(18,2) NOT NULL DEFAULT 0,
        duty_paid NUMERIC(18,2) NOT NULL DEFAULT 0,
        duty_relief_removal NUMERIC(18,2) NOT NULL DEFAULT 0,
        duty_free_exit_savings NUMERIC(18,2) NOT NULL DEFAULT 0,
        last_admission_date DATE,
        currency VARCHAR(3) NOT NULL DEFAULT 'USD',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_fz_inventory_balances
          CHECK (admitted_quantity >= 0 AND admitted_value >= 0 AND removed_quantity >= 0 AND removed_value >= 0 AND exported_quantity >= 0 AND exported_value >= 0 AND scrapped_quantity >= 0 AND scrapped_value >= 0),
        CONSTRAINT chk_fz_inventory_zone
          CHECK (in_zone_quantity >= 0 AND in_zone_value >= 0 AND weighted_average_cost >= 0),
        CONSTRAINT chk_fz_inventory_duty
          CHECK (duty_deferred >= 0 AND duty_paid >= 0 AND duty_relief_removal >= 0 AND duty_free_exit_savings >= 0),
        CONSTRAINT uq_fz_inventory_site_hts UNIQUE (organization_id, site_id, hts_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fz_inventory_org ON fz_inventory(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fz_inventory_org_hts ON fz_inventory(organization_id, hts_code)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS db_claims (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        claim_number VARCHAR(40) NOT NULL,
        claim_type VARCHAR(24) NOT NULL
          CHECK (claim_type IN ('direct_identification','substitution','manufacturing','rejected_merchandise','unused_merchandise')),
        statute_ref VARCHAR(60) NOT NULL DEFAULT '19 USC 1313',
        claim_period_start DATE NOT NULL,
        claim_period_end DATE NOT NULL,
        filing_week VARCHAR(10) NOT NULL,
        claimed_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        status VARCHAR(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','filed','under_review','approved','paid','denied','liquidated')),
        filed_date DATE,
        cbp_paid_date DATE,
        filing_deadline DATE,
        late_filing BOOLEAN NOT NULL DEFAULT FALSE,
        import_date DATE,
        broker_fee NUMERIC(18,2) NOT NULL DEFAULT 0,
        broker_fee_pct NUMERIC(8,4) NOT NULL DEFAULT 0,
        net_recovery NUMERIC(18,2) NOT NULL DEFAULT 0,
        liquidation_reserve_pct NUMERIC(8,4) NOT NULL DEFAULT 0,
        liquidation_reserve_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        denied_reason VARCHAR(240) NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_db_claim_period CHECK (claim_period_end >= claim_period_start),
        CONSTRAINT chk_db_claim_amounts
          CHECK (claimed_amount >= 0 AND broker_fee >= 0 AND net_recovery >= 0 AND liquidation_reserve_pct >= 0 AND liquidation_reserve_amount >= 0),
        CONSTRAINT uq_db_claim_number UNIQUE (organization_id, claim_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_db_claim_org ON db_claims(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_db_claim_org_status ON db_claims(organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_db_claim_org_period ON db_claims(organization_id, claim_period_start, claim_period_end)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_db_claim_org_late ON db_claims(organization_id, late_filing)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS db_lines (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        claim_id UUID NOT NULL REFERENCES db_claims(id) ON DELETE CASCADE,
        entry_number VARCHAR(60) NOT NULL DEFAULT '',
        export_date DATE NOT NULL,
        hts_code VARCHAR(20) NOT NULL,
        hts_description VARCHAR(240) NOT NULL DEFAULT '',
        exported_quantity NUMERIC(18,4) NOT NULL DEFAULT 0,
        export_value NUMERIC(18,2) NOT NULL DEFAULT 0,
        drawback_rate_pct NUMERIC(8,4) NOT NULL DEFAULT 0,
        drawback_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_db_line_values
          CHECK (exported_quantity >= 0 AND export_value >= 0 AND drawback_rate_pct >= 0 AND drawback_amount >= 0)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_db_line_org ON db_lines(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_db_line_org_claim ON db_lines(organization_id, claim_id, export_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_db_line_org_entry ON db_lines(organization_id, entry_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_db_line_org_hts ON db_lines(organization_id, hts_code, export_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS db_rates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        hts_code VARCHAR(20) NOT NULL,
        hts_description VARCHAR(240) NOT NULL DEFAULT '',
        rate_pct NUMERIC(8,4) NOT NULL DEFAULT 0,
        effective_from DATE NOT NULL,
        effective_to DATE,
        source VARCHAR(16) NOT NULL DEFAULT 'column 1 general'
          CHECK (source IN ('column 1 general','column 1 special')),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        notes VARCHAR(240) NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_db_rate_values
          CHECK (rate_pct >= 0 AND (effective_to IS NULL OR effective_to >= effective_from)),
        CONSTRAINT uq_db_rate_window UNIQUE (organization_id, hts_code, source, effective_from)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_db_rate_org ON db_rates(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_db_rate_org_hts ON db_rates(organization_id, hts_code, effective_from)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_db_rate_org_active ON db_rates(organization_id, is_active)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS db_rates`);
    await runner.query(`DROP TABLE IF EXISTS db_lines`);
    await runner.query(`DROP TABLE IF EXISTS db_claims`);
    await runner.query(`DROP TABLE IF EXISTS fz_inventory`);
    await runner.query(`DROP TABLE IF EXISTS fz_admissions`);
    await runner.query(`DROP TABLE IF EXISTS fz_sites`);
  }
}