import { MigrationInterface, QueryRunner } from 'typeorm';

export class FraudDetection20261209030000 implements MigrationInterface {
  name = 'FraudDetection20261209030000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fraud_rules (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(200) NOT NULL,
        description text DEFAULT '',
        type varchar(40) NOT NULL,
        status varchar(24) DEFAULT 'draft',
        severity varchar(16) DEFAULT 'medium',
        conditions jsonb DEFAULT '[]'::jsonb,
        actions jsonb DEFAULT '[]'::jsonb,
        schedule jsonb DEFAULT '{}'::jsonb,
        thresholds jsonb DEFAULT '{}'::jsonb,
        trigger_count int DEFAULT 0,
        false_positive_count int DEFAULT 0,
        true_positive_count int DEFAULT 0,
        last_triggered_at timestamp without time zone,
        created_by uuid,
        version int DEFAULT 1,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_fraud_rules_org_name
        ON fraud_rules (organization_id, name);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_fraud_rules_org_status
        ON fraud_rules (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_fraud_rules_org_type
        ON fraud_rules (organization_id, type, severity);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fraud_alerts (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        reference_type varchar(60) NOT NULL,
        reference_id varchar NOT NULL,
        status varchar(24) DEFAULT 'open',
        triggered_rules jsonb DEFAULT '[]'::jsonb,
        evidence jsonb DEFAULT '[]'::jsonb,
        risk_score jsonb DEFAULT '{}'::jsonb,
        context jsonb DEFAULT '{}'::jsonb,
        decision jsonb,
        false_positive_votes int DEFAULT 0,
        true_positive_votes int DEFAULT 0,
        reviewed_by uuid,
        reviewed_at timestamp without time zone,
        created_by uuid,
        version int DEFAULT 1,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_fraud_alerts_org_reference
        ON fraud_alerts (organization_id, reference_type, reference_id);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_fraud_alerts_org_status
        ON fraud_alerts (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_fraud_alerts_org_risk
        ON fraud_alerts (organization_id, (risk_score->>'overall')::int, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_fraud_alerts_reference
        ON fraud_alerts (reference_type, reference_id);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fraud_cases (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        case_number varchar(100) NOT NULL,
        title varchar(200) NOT NULL,
        description text DEFAULT '',
        status varchar(24) DEFAULT 'open',
        priority varchar(16) DEFAULT 'medium',
        alert_ids jsonb DEFAULT '[]'::jsonb,
        findings jsonb DEFAULT '[]'::jsonb,
        actions jsonb DEFAULT '[]'::jsonb,
        resolution jsonb,
        assigned_to uuid,
        assigned_at timestamp without time zone,
        due_date timestamp without time zone,
        closed_at timestamp without time zone,
        total_financial_impact numeric DEFAULT 0,
        total_recovered numeric DEFAULT 0,
        created_by uuid,
        version int DEFAULT 1,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_fraud_cases_org_status
        ON fraud_cases (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_fraud_cases_org_priority
        ON fraud_cases (organization_id, priority, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_fraud_cases_org_assignee
        ON fraud_cases (organization_id, assigned_to);
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS fraud_cases`);
    await runner.query(`DROP TABLE IF EXISTS fraud_alerts`);
    await runner.query(`DROP TABLE IF EXISTS fraud_rules`);
  }
}
