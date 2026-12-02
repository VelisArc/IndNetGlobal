import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Feature Flag Targeting & Gradual Rollout.
 *
 * Tables:
 *   feature_flags        - flag definition, default variant, rollout %
 *   targeting_rules      - attribute conditions gating a flag
 *   audience_segments    - named reusable attribute condition sets
 *   flag_evaluations     - append-only evaluation audit trail
 */
export class FeatureTargeting20261220010000 implements MigrationInterface {
  name = 'FeatureTargeting20261220010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS feature_flags (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        key VARCHAR(120) NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        enabled BOOLEAN NOT NULL DEFAULT FALSE,
        default_variant VARCHAR(10) NOT NULL DEFAULT 'off'
          CHECK (default_variant IN ('on','off')),
        rollout_percentage NUMERIC(5,2) NOT NULL DEFAULT 0
          CHECK (rollout_percentage >= 0 AND rollout_percentage <= 100),
        created_by VARCHAR(100),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','archived')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_feature_flag_key UNIQUE (organization_id, key)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_feature_flag_org ON feature_flags(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_feature_flag_enabled ON feature_flags(organization_id, enabled)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS targeting_rules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        flag_id UUID NOT NULL REFERENCES feature_flags(id) ON DELETE CASCADE,
        name VARCHAR(160) NOT NULL,
        conditions TEXT NOT NULL,
        priority INTEGER NOT NULL DEFAULT 0,
        enabled BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_targeting_rule_org ON targeting_rules(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_targeting_rule_flag ON targeting_rules(organization_id, flag_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_targeting_rule_enabled ON targeting_rules(organization_id, enabled)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS audience_segments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        name VARCHAR(160) NOT NULL,
        description TEXT,
        conditions TEXT NOT NULL,
        member_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_audience_segment_name UNIQUE (organization_id, name)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_audience_segment_org ON audience_segments(organization_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS flag_evaluations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        flag_id UUID NOT NULL REFERENCES feature_flags(id) ON DELETE CASCADE,
        user_id VARCHAR(100),
        variant VARCHAR(10) NOT NULL CHECK (variant IN ('on','off')),
        reason VARCHAR(20) NOT NULL CHECK (reason IN ('targeting','rollout','default')),
        evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_flag_eval_org ON flag_evaluations(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_flag_eval_flag ON flag_evaluations(organization_id, flag_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_flag_eval_user ON flag_evaluations(organization_id, user_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_flag_eval_at ON flag_evaluations(organization_id, evaluated_at)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS flag_evaluations`);
    await runner.query(`DROP TABLE IF EXISTS audience_segments`);
    await runner.query(`DROP TABLE IF EXISTS targeting_rules`);
    await runner.query(`DROP TABLE IF EXISTS feature_flags`);
  }
}
