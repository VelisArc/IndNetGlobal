import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Supplier risk scoring engine: weighted component model, versioned snapshots
 * and organization configuration.
 */
export class SupplierRiskScoring20261129232000
  implements MigrationInterface
{
  name = 'SupplierRiskScoring20261129232000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS supplier_risk_configs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      weights json NOT NULL DEFAULT '{"delivery":0.25,"quality":0.2,"commercial":0.15,"responsiveness":0.1,"dispute":0.1,"verification":0.1,"concentration":0.1}',
      low_band_min integer NOT NULL DEFAULT 80,
      moderate_band_min integer NOT NULL DEFAULT 60,
      elevated_band_min integer NOT NULL DEFAULT 45,
      high_band_min integer NOT NULL DEFAULT 30,
      concentration_threshold numeric(8,4) NOT NULL DEFAULT 0.35,
      window_days integer NOT NULL DEFAULT 365,
      paused boolean NOT NULL DEFAULT false,
      notify_on_degradation boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_risk_config_bands" CHECK (high_band_min <= elevated_band_min AND elevated_band_min <= moderate_band_min AND moderate_band_min <= low_band_min),
      CONSTRAINT "CHK_risk_config_window" CHECK (window_days >= 30 AND window_days <= 1825)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_supplier_risk_config_org" ON supplier_risk_configs (organization_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS supplier_risk_snapshots (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      supplier_id uuid,
      supplier_name varchar(300) NOT NULL DEFAULT '',
      band varchar(20) NOT NULL DEFAULT 'moderate',
      version integer NOT NULL DEFAULT 1,
      composite_score integer NOT NULL DEFAULT 50,
      delivery_score integer NOT NULL DEFAULT 50,
      quality_score integer NOT NULL DEFAULT 50,
      commercial_score integer NOT NULL DEFAULT 50,
      responsiveness_score integer NOT NULL DEFAULT 50,
      dispute_score integer NOT NULL DEFAULT 50,
      verification_score integer NOT NULL DEFAULT 50,
      concentration_score integer NOT NULL DEFAULT 50,
      blacklisted boolean NOT NULL DEFAULT false,
      purchase_orders integer NOT NULL DEFAULT 0,
      on_time_deliveries integer NOT NULL DEFAULT 0,
      late_deliveries integer NOT NULL DEFAULT 0,
      open_ncrs integer NOT NULL DEFAULT 0,
      critical_ncrs integer NOT NULL DEFAULT 0,
      open_disputes integer NOT NULL DEFAULT 0,
      active_rate_contracts integer NOT NULL DEFAULT 0,
      quote_response_rate numeric(6,4),
      spend_total numeric(16,2) NOT NULL DEFAULT 0,
      spend_share numeric(8,4) NOT NULL DEFAULT 0,
      contract_coverage numeric(8,4) NOT NULL DEFAULT 0,
      data_completeness numeric(6,4) NOT NULL DEFAULT 0,
      manual_adjustment integer NOT NULL DEFAULT 0,
      override_reason text NOT NULL DEFAULT '',
      summary varchar(500) NOT NULL DEFAULT '',
      recommendations json NOT NULL DEFAULT '[]',
      acknowledged_by uuid,
      acknowledged_by_name varchar(200) NOT NULL DEFAULT '',
      acknowledged_at timestamp,
      computed_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_risk_band" CHECK (band IN ('low','moderate','elevated','high','critical'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_supplier_risk_version" ON supplier_risk_snapshots (organization_id, supplier_id, version)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_supplier_risk_org_band" ON supplier_risk_snapshots (organization_id, band, computed_at DESC)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS supplier_risk_snapshots');
    await runner.query('DROP TABLE IF EXISTS supplier_risk_configs');
  }
}