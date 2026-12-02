import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SOX / ICFR Internal Controls, Testing, Deficiencies & Segregation of Duties.
 *
 * Tables:
 *   sox_controls       - key internal controls under management assertion
 *   sox_control_tests  - design / operating-effectiveness test results
 *   sox_deficiencies   - deficiencies, significant deficiencies, material weaknesses
 *   sox_sod_rules      - mutually exclusive activity pairs
 *   sox_sod_conflicts  - detected segregation-of-duties conflicts
 *   sox_events         - append-only lifecycle timeline
 */
export class SoxCompliance20261231040000 implements MigrationInterface {
  name = 'SoxCompliance20261231040000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sox_controls (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(240) NOT NULL,
        control_type VARCHAR(20) NOT NULL DEFAULT 'preventive'
          CHECK (control_type IN ('preventive','detective','corrective')),
        category VARCHAR(20) NOT NULL DEFAULT 'financial'
          CHECK (category IN ('itgc','financial','operational')),
        frequency VARCHAR(20) NOT NULL DEFAULT 'monthly'
          CHECK (frequency IN ('continuous','daily','weekly','monthly','quarterly','annual')),
        owner_id VARCHAR(100),
        risk_rating VARCHAR(10) NOT NULL DEFAULT 'medium'
          CHECK (risk_rating IN ('high','medium','low')),
        description TEXT,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','retired')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_sox_control_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_control_org ON sox_controls(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_control_status ON sox_controls(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_control_category ON sox_controls(organization_id, category)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sox_control_tests (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        control_id UUID NOT NULL REFERENCES sox_controls(id) ON DELETE CASCADE,
        period VARCHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        sample_size INTEGER NOT NULL DEFAULT 0 CHECK (sample_size >= 0),
        sample_passed INTEGER NOT NULL DEFAULT 0 CHECK (sample_passed >= 0),
        deviation_count INTEGER NOT NULL DEFAULT 0 CHECK (deviation_count >= 0),
        deviation_rate NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (deviation_rate >= 0),
        conclusion VARCHAR(24) NOT NULL DEFAULT 'not_tested'
          CHECK (conclusion IN ('effective','partially_effective','ineffective','not_tested')),
        tested_by VARCHAR(100),
        tested_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_test_org ON sox_control_tests(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_test_control ON sox_control_tests(organization_id, control_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_test_period ON sox_control_tests(organization_id, period)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sox_deficiencies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        control_id UUID NOT NULL REFERENCES sox_controls(id) ON DELETE CASCADE,
        test_id UUID REFERENCES sox_control_tests(id) ON DELETE SET NULL,
        severity VARCHAR(28) NOT NULL
          CHECK (severity IN ('deficiency','significant_deficiency','material_weakness')),
        description TEXT NOT NULL,
        remediation_plan TEXT,
        owner_id VARCHAR(100),
        due_date DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','in_remediation','remediated','accepted')),
        remediated_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_def_org ON sox_deficiencies(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_def_control ON sox_deficiencies(organization_id, control_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_def_severity ON sox_deficiencies(organization_id, severity)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_def_status ON sox_deficiencies(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sox_sod_rules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        description VARCHAR(240) NOT NULL,
        activity_a VARCHAR(120) NOT NULL,
        activity_b VARCHAR(120) NOT NULL,
        risk_level VARCHAR(10) NOT NULL DEFAULT 'high'
          CHECK (risk_level IN ('high','medium','low')),
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_sox_sod_code UNIQUE (organization_id, code),
        CONSTRAINT chk_sox_sod_diff CHECK (activity_a <> activity_b)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_sod_org ON sox_sod_rules(organization_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sox_sod_conflicts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        rule_id UUID NOT NULL REFERENCES sox_sod_rules(id) ON DELETE CASCADE,
        user_id VARCHAR(100) NOT NULL,
        role VARCHAR(160),
        risk_level VARCHAR(10) NOT NULL DEFAULT 'high'
          CHECK (risk_level IN ('high','medium','low')),
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','mitigated','accepted')),
        mitigation TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_conf_org ON sox_sod_conflicts(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_conf_rule ON sox_sod_conflicts(organization_id, rule_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_conf_status ON sox_sod_conflicts(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_conf_user ON sox_sod_conflicts(organization_id, user_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sox_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        entity_type VARCHAR(60) NOT NULL,
        entity_id UUID NOT NULL,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_event_org ON sox_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sox_event_entity ON sox_events(organization_id, entity_type, entity_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS sox_events`);
    await runner.query(`DROP TABLE IF EXISTS sox_sod_conflicts`);
    await runner.query(`DROP TABLE IF EXISTS sox_sod_rules`);
    await runner.query(`DROP TABLE IF EXISTS sox_deficiencies`);
    await runner.query(`DROP TABLE IF EXISTS sox_control_tests`);
    await runner.query(`DROP TABLE IF EXISTS sox_controls`);
  }
}