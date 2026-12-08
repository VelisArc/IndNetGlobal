import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Unified Risk Radar & Early Warning System — additive, idempotent migration.
 *
 * Creates the indicator-driven risk model, the immutable assessment history
 * and the early-warning audit trail with all tenant-scoped indexes.
 */
export class RiskRadar20270101010000 implements MigrationInterface {
  name = 'RiskRadar20270101010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ==================== risk_radar_risks ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "risk_radar_risks" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "title" varchar(255) NOT NULL,
        "description" text,
        "category" varchar(60) NOT NULL,
        "tier" varchar(20) NOT NULL DEFAULT 'tier_2',
        "composite_score" decimal(5,2) NOT NULL DEFAULT 0,
        "expected_loss" decimal(18,2),
        "impact_estimate" decimal(18,2),
        "severity" varchar(20) NOT NULL DEFAULT 'low',
        "trend" varchar(20) NOT NULL DEFAULT 'stable',
        "status" varchar(20) NOT NULL DEFAULT 'monitoring',
        "entity_type" varchar(100),
        "entity_id" uuid,
        "entity_label" varchar(255),
        "source_module" varchar(100),
        "source_entity_id" uuid,
        "owner_user_id" uuid,
        "detected_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "last_reassessed_at" timestamptz,
        "next_review_at" timestamptz,
        "escalated_at" timestamptz,
        "resolved_at" timestamptz,
        "tolerance" jsonb,
        "mitigation" jsonb,
        "history" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_rrr_org_status" ON "risk_radar_risks" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_rrr_org_severity" ON "risk_radar_risks" ("organization_id", "severity")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_rrr_org_category" ON "risk_radar_risks" ("organization_id", "category")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_rrr_org_tier" ON "risk_radar_risks" ("organization_id", "tier")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_rrr_org_owner" ON "risk_radar_risks" ("organization_id", "owner_user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_rrr_org_entity" ON "risk_radar_risks" ("organization_id", "entity_type", "entity_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_rrr_status_severity_score" ON "risk_radar_risks" ("status", "severity", "composite_score")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_rrr_org_next_review" ON "risk_radar_risks" ("organization_id", "next_review_at")`);

    // ==================== risk_radar_indicators ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "risk_radar_indicators" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "risk_id" uuid NOT NULL,
        "code" varchar(100) NOT NULL,
        "label" varchar(255) NOT NULL,
        "definition" text,
        "kind" varchar(20) NOT NULL DEFAULT 'quantitative',
        "direction" varchar(30) NOT NULL DEFAULT 'higher_is_worse',
        "source_type" varchar(30) NOT NULL DEFAULT 'manual',
        "unit" varchar(50),
        "thresholds" jsonb NOT NULL,
        "current_score" decimal(5,2) NOT NULL DEFAULT 0,
        "previous_score" decimal(5,2) NOT NULL DEFAULT 0,
        "band" varchar(20) NOT NULL DEFAULT 'low',
        "readings" jsonb,
        "statistics" jsonb,
        "last_recorded_at" timestamptz,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "fk_indicator_risk" FOREIGN KEY ("risk_id") REFERENCES "risk_radar_risks"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_indicator_risk_code" ON "risk_radar_indicators" ("risk_id", "code")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_indicator_org_kind" ON "risk_radar_indicators" ("organization_id", "kind")`);

    // ==================== risk_radar_assessments ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "risk_radar_assessments" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "risk_id" uuid NOT NULL,
        "trigger" varchar(30) NOT NULL DEFAULT 'manual',
        "scope" varchar(30) NOT NULL DEFAULT 'single_risk',
        "snapshot" jsonb NOT NULL,
        "delta" jsonb,
        "assessed_by" uuid,
        "assessed_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "note" text,
        "is_early_warning" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "fk_assessment_risk" FOREIGN KEY ("risk_id") REFERENCES "risk_radar_risks"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_assessment_risk_time" ON "risk_radar_assessments" ("risk_id", "assessed_at")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_assessment_org_time" ON "risk_radar_assessments" ("organization_id", "assessed_at")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_assessment_org_trigger" ON "risk_radar_assessments" ("organization_id", "trigger")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_assessment_early_warning" ON "risk_radar_assessments" ("organization_id", "is_early_warning", "assessed_at")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "risk_radar_assessments"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "risk_radar_indicators"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "risk_radar_risks"`);
  }
}