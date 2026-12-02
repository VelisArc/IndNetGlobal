import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Statistical Process Control: control charts, observations, rule violations,
 * capability studies and Gauge R&R measurement-system studies.
 *
 * Additive only; no existing table is altered. The migration is a no-op on
 * SQLite, where the entity metadata drives `synchronize()`.
 */
export class SpcProcessControl20261211010000 implements MigrationInterface {
  name = 'SpcProcessControl20261211010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS spc_control_charts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        chart_code VARCHAR(80) NOT NULL,
        title VARCHAR(250) NOT NULL,
        chart_type VARCHAR(30) NOT NULL
          CHECK (chart_type IN ('xbar_r','xbar_s','i_mr','c','u','p','np')),
        process_name VARCHAR(40) NOT NULL DEFAULT '',
        sku VARCHAR(120) NOT NULL DEFAULT '',
        characteristic VARCHAR(250) NOT NULL DEFAULT '',
        unit VARCHAR(30) NOT NULL DEFAULT '',
        subgroup_size INTEGER NOT NULL DEFAULT 1
          CHECK (subgroup_size >= 1 AND subgroup_size <= 25),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','paused','archived')),
        lower_spec_limit NUMERIC(18,6),
        upper_spec_limit NUMERIC(18,6),
        target_value NUMERIC(18,6),
        center_line NUMERIC(18,6),
        upper_control_limit NUMERIC(18,6),
        lower_control_limit NUMERIC(18,6),
        process_sigma NUMERIC(18,6),
        observation_count INTEGER NOT NULL DEFAULT 0,
        violation_count INTEGER NOT NULL DEFAULT 0,
        enabled_rules TEXT NOT NULL DEFAULT '[]',
        notes TEXT NOT NULL DEFAULT '',
        owner_id UUID,
        owner_name VARCHAR(200) NOT NULL DEFAULT '',
        last_analyzed_at TIMESTAMPTZ,
        version INTEGER NOT NULL DEFAULT 1,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_spc_chart_spec_limits"
          CHECK (lower_spec_limit IS NULL OR upper_spec_limit IS NULL
                 OR upper_spec_limit > lower_spec_limit)
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_spc_chart_code ON spc_control_charts(organization_id, chart_code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_spc_charts_org_status ON spc_control_charts(organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_spc_charts_org_process ON spc_control_charts(organization_id, process_name)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS spc_observations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        chart_id UUID NOT NULL,
        sequence INTEGER NOT NULL,
        value NUMERIC(18,6) NOT NULL,
        units_inspected INTEGER,
        lot_number VARCHAR(120) NOT NULL DEFAULT '',
        operator_name VARCHAR(200) NOT NULL DEFAULT '',
        source VARCHAR(30) NOT NULL DEFAULT 'manual'
          CHECK (source IN ('manual','inspection','sensor','import','api')),
        inspection_id UUID,
        notes TEXT NOT NULL DEFAULT '',
        observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        recorded_by UUID,
        recorded_by_name VARCHAR(200) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_spc_obs_units"
          CHECK (units_inspected IS NULL OR units_inspected >= 0)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_spc_obs_chart_seq ON spc_observations(organization_id, chart_id, sequence)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_spc_obs_chart_time ON spc_observations(organization_id, chart_id, observed_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_spc_obs_inspection ON spc_observations(organization_id, inspection_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS spc_violations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        chart_id UUID NOT NULL,
        rule VARCHAR(20) NOT NULL
          CHECK (rule IN ('rule_1','rule_2','rule_3','rule_4','rule_5','rule_6','rule_7')),
        severity VARCHAR(20) NOT NULL DEFAULT 'medium'
          CHECK (severity IN ('low','medium','high','critical')),
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','investigating','contained','closed','dismissed')),
        start_index INTEGER NOT NULL,
        end_index INTEGER NOT NULL,
        point_count INTEGER NOT NULL DEFAULT 1,
        description TEXT NOT NULL DEFAULT '',
        trigger_value NUMERIC(18,6),
        center_line NUMERIC(18,6),
        upper_control_limit NUMERIC(18,6),
        lower_control_limit NUMERIC(18,6),
        ncr_id UUID,
        operation_task_id UUID,
        investigation_notes TEXT NOT NULL DEFAULT '',
        root_cause TEXT NOT NULL DEFAULT '',
        corrective_action TEXT NOT NULL DEFAULT '',
        owner_id UUID,
        owner_name VARCHAR(200) NOT NULL DEFAULT '',
        closed_at TIMESTAMPTZ,
        version INTEGER NOT NULL DEFAULT 1,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_spc_violation_index"
          CHECK (start_index >= 0 AND end_index >= start_index)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_spc_violations_org_status ON spc_violations(organization_id, status, severity, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_spc_violations_chart ON spc_violations(organization_id, chart_id, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS spc_capability_studies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        chart_id UUID NOT NULL,
        study_code VARCHAR(80) NOT NULL,
        sample_size INTEGER NOT NULL DEFAULT 0,
        observed_mean NUMERIC(18,6),
        observed_std_dev NUMERIC(18,6),
        within_sigma NUMERIC(18,6),
        overall_sigma NUMERIC(18,6),
        lower_spec_limit NUMERIC(18,6),
        upper_spec_limit NUMERIC(18,6),
        target_value NUMERIC(18,6),
        cp NUMERIC(12,4),
        cpk NUMERIC(12,4),
        pp NUMERIC(12,4),
        ppk NUMERIC(12,4),
        ppm_above NUMERIC(18,2),
        ppm_below NUMERIC(18,2),
        ppm_out_of_spec NUMERIC(18,2),
        verdict VARCHAR(20) NOT NULL DEFAULT 'undefined'
          CHECK (verdict IN ('capable','marginal','incapable','undefined')),
        rationale TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_by_name VARCHAR(200) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_spc_cap_limits"
          CHECK (lower_spec_limit IS NULL OR upper_spec_limit IS NULL
                 OR upper_spec_limit > lower_spec_limit)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_spc_cap_org_chart ON spc_capability_studies(organization_id, chart_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_spc_cap_org_verdict ON spc_capability_studies(organization_id, verdict, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS spc_gauge_rr_studies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        chart_id UUID NOT NULL,
        study_code VARCHAR(80) NOT NULL,
        asset_id UUID,
        instrument_name VARCHAR(200) NOT NULL DEFAULT '',
        measurement_method VARCHAR(120) NOT NULL DEFAULT '',
        part_count INTEGER NOT NULL DEFAULT 0,
        operator_count INTEGER NOT NULL DEFAULT 0,
        measurement_count INTEGER NOT NULL DEFAULT 0,
        percent_study_variation NUMERIC(12,4),
        percent_tolerance NUMERIC(12,4),
        repeatability_std_dev NUMERIC(18,6),
        reproducibility_std_dev NUMERIC(18,6),
        total_std_dev NUMERIC(18,6),
        part_to_part_std_dev NUMERIC(18,6),
        ndc INTEGER,
        verdict VARCHAR(20) NOT NULL DEFAULT 'undefined'
          CHECK (verdict IN ('acceptable','marginal','unacceptable','undefined')),
        rationale TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_by_name VARCHAR(200) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_spc_gauge_org_chart ON spc_gauge_rr_studies(organization_id, chart_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_spc_gauge_org_asset ON spc_gauge_rr_studies(organization_id, asset_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    // Children first so the drop order never violates a foreign key.
    await runner.query(`DROP TABLE IF EXISTS spc_gauge_rr_studies`);
    await runner.query(`DROP TABLE IF EXISTS spc_capability_studies`);
    await runner.query(`DROP TABLE IF EXISTS spc_violations`);
    await runner.query(`DROP TABLE IF EXISTS spc_observations`);
    await runner.query(`DROP TABLE IF EXISTS spc_control_charts`);
  }
}
