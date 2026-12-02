import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cold Chain Management.
 *
 * Tables:
 *   cold_chain_assets            - temperature-controlled assets (reefer, cold room, etc.)
 *   cold_chain_shipments         - temperature-controlled shipments
 *   cold_chain_temperature_logs  - temperature / humidity readings with excursion flags
 *   cold_chain_compliance_rules  - acceptable temperature bounds per scope
 *   cold_chain_alerts            - temperature excursion / compliance alerts
 *   cold_chain_certificates      - GDP/HACCP/FDA cold chain certificates
 */
export class ColdChainManagement20261219010000 implements MigrationInterface {
  name = 'ColdChainManagement20261219010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cold_chain_assets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        asset_code VARCHAR(60) NOT NULL,
        asset_name VARCHAR(200) NOT NULL,
        asset_type VARCHAR(40) NOT NULL
          CHECK (asset_type IN ('reefer_truck','reefer_container','cold_room','freezer_room','refrigerated_van','thermal_box')),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','maintenance','out_of_service','retired')),
        location VARCHAR(120),
        min_temperature_c NUMERIC(5,2) NOT NULL DEFAULT 0,
        max_temperature_c NUMERIC(5,2) NOT NULL DEFAULT 0,
        target_temperature_c NUMERIC(5,2) NOT NULL DEFAULT 0,
        monitoring_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        monitoring_interval_seconds INTEGER NOT NULL DEFAULT 300 CHECK (monitoring_interval_seconds >= 30 AND monitoring_interval_seconds <= 86400),
        notes TEXT DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cold_chain_asset_code UNIQUE (organization_id, asset_code),
        CONSTRAINT chk_cold_chain_asset_temp CHECK (max_temperature_c >= min_temperature_c)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cca_org_type ON cold_chain_assets(organization_id, asset_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cca_org_status ON cold_chain_assets(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cold_chain_shipments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        shipment_number VARCHAR(60) NOT NULL,
        shipment_name VARCHAR(200) NOT NULL,
        asset_id UUID NOT NULL,
        mode VARCHAR(20) NOT NULL DEFAULT 'road'
          CHECK (mode IN ('road','rail','air','sea')),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','planned','loaded','in_transit','delivered','exception','cancelled')),
        origin VARCHAR(200),
        destination VARCHAR(200),
        planned_start DATE,
        planned_end DATE,
        actual_start DATE,
        actual_end DATE,
        min_temperature_c NUMERIC(5,2) NOT NULL DEFAULT 0,
        max_temperature_c NUMERIC(5,2) NOT NULL DEFAULT 0,
        target_temperature_c NUMERIC(5,2) NOT NULL DEFAULT 0,
        total_value NUMERIC(16,2) NOT NULL DEFAULT 0,
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        notes TEXT DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cold_chain_shipment_number UNIQUE (organization_id, shipment_number),
        CONSTRAINT chk_cold_chain_shipment_temp CHECK (max_temperature_c >= min_temperature_c)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ccs_org_status ON cold_chain_shipments(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ccs_asset ON cold_chain_shipments(organization_id, asset_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ccs_dates ON cold_chain_shipments(planned_start, planned_end)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cold_chain_temperature_logs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        asset_id UUID,
        shipment_id UUID,
        source VARCHAR(16) NOT NULL DEFAULT 'sensor'
          CHECK (source IN ('sensor','manual','gateway','api')),
        temperature_c NUMERIC(5,2) NOT NULL,
        humidity_pct NUMERIC(5,2),
        latitude NUMERIC(9,6),
        longitude NUMERIC(9,6),
        recorded_at TIMESTAMPTZ NOT NULL,
        is_excursion BOOLEAN NOT NULL DEFAULT FALSE,
        notes TEXT DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cctl_org_asset ON cold_chain_temperature_logs(organization_id, asset_id, recorded_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cctl_org_shipment ON cold_chain_temperature_logs(organization_id, shipment_id, recorded_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cctl_recorded_at ON cold_chain_temperature_logs(recorded_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cctl_excursion ON cold_chain_temperature_logs(organization_id, is_excursion, recorded_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cold_chain_compliance_rules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        rule_name VARCHAR(120) NOT NULL,
        description TEXT DEFAULT '',
        scope VARCHAR(20) NOT NULL DEFAULT 'global'
          CHECK (scope IN ('product_category','asset','lane','global')),
        product_category VARCHAR(120),
        asset_id UUID,
        lane VARCHAR(120),
        min_temperature_c NUMERIC(5,2) NOT NULL DEFAULT 0,
        max_temperature_c NUMERIC(5,2) NOT NULL DEFAULT 0,
        target_temperature_c NUMERIC(5,2) NOT NULL DEFAULT 0,
        excursion_threshold_minutes INTEGER NOT NULL DEFAULT 15 CHECK (excursion_threshold_minutes >= 1 AND excursion_threshold_minutes <= 10080),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        notes TEXT DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cccr_org_scope ON cold_chain_compliance_rules(organization_id, scope)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cccr_category ON cold_chain_compliance_rules(organization_id, product_category)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cold_chain_alerts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        alert_code VARCHAR(60) NOT NULL,
        alert_type VARCHAR(30) NOT NULL
          CHECK (alert_type IN ('temperature_excursion','sensor_offline','compliance_breach','equipment_fault')),
        severity VARCHAR(10) NOT NULL DEFAULT 'warning'
          CHECK (severity IN ('info','warning','critical')),
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','acknowledged','resolved','closed')),
        asset_id UUID,
        shipment_id UUID,
        temperature_log_id UUID,
        observed_temperature_c NUMERIC(5,2),
        expected_min_temperature_c NUMERIC(5,2),
        expected_max_temperature_c NUMERIC(5,2),
        started_at TIMESTAMPTZ,
        resolved_at TIMESTAMPTZ,
        duration_minutes INTEGER NOT NULL DEFAULT 0,
        message TEXT DEFAULT '',
        resolution_notes TEXT DEFAULT '',
        acknowledged_by UUID,
        acknowledged_at TIMESTAMPTZ,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cca2_org_status ON cold_chain_alerts(organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cca2_severity ON cold_chain_alerts(organization_id, severity)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cca2_shipment ON cold_chain_alerts(organization_id, shipment_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cca2_asset ON cold_chain_alerts(organization_id, asset_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cold_chain_certificates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        certificate_number VARCHAR(60) NOT NULL,
        certificate_name VARCHAR(200) NOT NULL,
        certificate_type VARCHAR(20) NOT NULL DEFAULT 'custom'
          CHECK (certificate_type IN ('gdp','haccp','fda','custom')),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','issued','expired','revoked')),
        asset_id UUID,
        lane VARCHAR(120),
        issue_date DATE,
        expiry_date DATE,
        issuing_authority VARCHAR(200),
        scope TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cold_chain_cert_number UNIQUE (organization_id, certificate_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cccert_org_status ON cold_chain_certificates(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cccert_org_asset ON cold_chain_certificates(organization_id, asset_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS cold_chain_certificates`);
    await runner.query(`DROP TABLE IF EXISTS cold_chain_alerts`);
    await runner.query(`DROP TABLE IF EXISTS cold_chain_compliance_rules`);
    await runner.query(`DROP TABLE IF EXISTS cold_chain_temperature_logs`);
    await runner.query(`DROP TABLE IF EXISTS cold_chain_shipments`);
    await runner.query(`DROP TABLE IF EXISTS cold_chain_assets`);
  }
}
