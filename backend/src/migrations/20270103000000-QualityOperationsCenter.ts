import { MigrationInterface, QueryRunner } from 'typeorm';

export class QualityOperationsCenterMigration20270103000000 implements MigrationInterface {
  name = 'QualityOperationsCenterMigration20270103000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Quality Dashboards
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "quality_dashboards" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "name" varchar(100) NOT NULL,
        "view_count" integer NOT NULL DEFAULT 0,
        "is_favorite" boolean NOT NULL DEFAULT false,
        "layout_config" jsonb NOT NULL DEFAULT '{}',
        "filters" jsonb NOT NULL DEFAULT '[]',
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_dashboards_org_created" ON "quality_dashboards" ("organization_id", "created_at")
    `);

    // Quality Predictions
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "quality_predictions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "sku" varchar(120) NOT NULL,
        "item_name" varchar(300) NOT NULL,
        "lot_number" varchar(120),
        "supplier_id" uuid,
        "supplier_name" varchar(300) NOT NULL,
        "predicted_defect_rate" decimal(5, 4) NOT NULL DEFAULT 0,
        "confidence_score" decimal(5, 4) NOT NULL DEFAULT 0,
        "prediction_status" varchar(30) NOT NULL DEFAULT 'pending',
        "factors" jsonb NOT NULL DEFAULT '{}',
        "model_version" varchar,
        "expires_at" TIMESTAMP,
        "recommendations" text NOT NULL DEFAULT '',
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_predictions_org" ON "quality_predictions" ("organization_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_predictions_sku_status" ON "quality_predictions" ("sku", "prediction_status")
    `);

    // Quality Incidents
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "quality_incidents" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "incident_number" varchar(100) NOT NULL UNIQUE,
        "title" varchar(300) NOT NULL,
        "description" text NOT NULL DEFAULT '',
        "status" varchar(50) NOT NULL DEFAULT 'reported',
        "severity" varchar(30) NOT NULL DEFAULT 'medium',
        "category" varchar(50) NOT NULL DEFAULT 'quality',
        "reported_by" uuid,
        "reported_by_name" varchar(200) NOT NULL DEFAULT '',
        "incident_location" jsonb NOT NULL DEFAULT '{}',
        "affected_products" jsonb NOT NULL DEFAULT '[]',
        "estimated_loss" decimal(15, 2) NOT NULL DEFAULT 0,
        "currency" varchar(10) NOT NULL DEFAULT 'USD',
        "investigation_status" varchar(50) NOT NULL DEFAULT 'open',
        "root_cause" text NOT NULL DEFAULT '',
        "immediate_actions" text NOT NULL DEFAULT '',
        "long_term_corrective_action" text NOT NULL DEFAULT '',
        "containment_start_date" TIMESTAMP,
        "containment_end_date" TIMESTAMP,
        "verified_by" uuid,
        "verified_by_name" varchar(200),
        "verification_date" TIMESTAMP,
        "verified_at" TIMESTAMP,
        "closed_at" TIMESTAMP,
        "additional_notes" text NOT NULL DEFAULT '',
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Quality Control Plans
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "quality_control_plans" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "sku" varchar(120) NOT NULL,
        "item_name" varchar(300) NOT NULL,
        "inspection_criteria" jsonb NOT NULL DEFAULT '{}',
        "sampling_plan" jsonb NOT NULL DEFAULT '{}',
        "test_methods" jsonb NOT NULL DEFAULT '[]',
        "specification_limits" jsonb NOT NULL DEFAULT '{}',
        "acceptable_quality_level" decimal(5, 4) NOT NULL DEFAULT 0.01,
        "lot_size_acceptable_loss" decimal(5, 4) NOT NULL DEFAULT 0.001,
        "sample_size_code" integer NOT NULL DEFAULT 2,
        "defect_thresholds" jsonb NOT NULL DEFAULT '{}',
        "action_flags" jsonb NOT NULL DEFAULT '{}',
        "consumer_verification" jsonb NOT NULL DEFAULT '{}',
        "requires_capa" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_quality_control_plans_sku" ON "quality_control_plans" ("organization_id", "sku")
    `);

    // Quality Certifications
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "quality_certifications" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "supplier_id" uuid,
        "supplier_name" varchar(300),
        "certification_name" varchar(100) NOT NULL,
        "certification_type" varchar(50) NOT NULL DEFAULT 'iso',
        "certificate_number" varchar(100) NOT NULL UNIQUE,
        "issue_date" TIMESTAMP,
        "expiry_date" TIMESTAMP,
        "renewal_due_date" TIMESTAMP,
        "issuing_authority" varchar(200) NOT NULL DEFAULT '',
        "scope" jsonb NOT NULL DEFAULT '{}',
        "scope_codes" jsonb NOT NULL DEFAULT '[]',
        "audit_results" jsonb NOT NULL DEFAULT '{}',
        "status" varchar(50) NOT NULL DEFAULT 'valid',
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_certifications_org" ON "quality_certifications" ("organization_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_certifications_supplier" ON "quality_certifications" ("supplier_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_certifications_expiry" ON "quality_certifications" ("expiry_date")
    `);

    // Quality Measurements
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "quality_measurements" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "sku" varchar(120) NOT NULL,
        "item_name" varchar(300) NOT NULL,
        "lot_number" varchar(120),
        "inspection_id" uuid,
        "ncr_id" uuid,
        "feature_name" varchar(100) NOT NULL,
        "measured_value" decimal(15, 6) NOT NULL,
        "specification_min" decimal(15, 6),
        "specification_max" decimal(15, 6),
        "tolerance" decimal(15, 6),
        "result_status" varchar(20) NOT NULL DEFAULT 'within',
        "disposition" varchar(20) NOT NULL DEFAULT 'pass',
        "measurement_date" TIMESTAMP,
        "measurement_method" varchar(100) NOT NULL DEFAULT 'manual',
        "instrument_id" varchar(200),
        "operator_name" varchar(200),
        "operator_id" uuid,
        "measurement_conditions" jsonb NOT NULL DEFAULT '{}',
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_measurements_org_timestamp" ON "quality_measurements" ("organization_id", "created_at")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_measurements_sku" ON "quality_measurements" ("sku")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_measurements_feature" ON "quality_measurements" ("feature_name")
    `);

    // Quality Control Charts
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "quality_control_charts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "sku" varchar(120) NOT NULL,
        "item_name" varchar(300) NOT NULL,
        "chart_type" varchar(20) NOT NULL DEFAULT 'x_bar',
        "subgroup_size" varchar(20) NOT NULL DEFAULT '2',
        "center_line" decimal(15, 6),
        "upper_control_limit" decimal(15, 6),
        "lower_control_limit" decimal(15, 6),
        "upper_specification_limit" decimal(15, 6),
        "lower_specification_limit" decimal(15, 6),
        "recent_points" jsonb NOT NULL DEFAULT '[]',
        "violations" jsonb NOT NULL DEFAULT '[]',
        "chart_parameters" jsonb NOT NULL DEFAULT '{}',
        "status" varchar(20) NOT NULL DEFAULT 'active',
        "last_update_sequence" integer NOT NULL DEFAULT 0,
        "metadata" jsonb NOT NULL DEFAULT '{}',
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_control_charts_org_item" ON "quality_control_charts" ("organization_id", "item_name")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_control_charts_sku" ON "quality_control_charts" ("sku")
    `);

    // Quality Rating Categories
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "quality_rating_categories" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "name" varchar(100) NOT NULL,
        "category_type" varchar(50) NOT NULL DEFAULT 'quality',
        "weight" decimal(5, 2) NOT NULL DEFAULT 1.00,
        "scoring_rules" jsonb NOT NULL DEFAULT '{}',
        "sort_order" integer NOT NULL DEFAULT 0,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_rating_categories_org" ON "quality_rating_categories" ("organization_id")
    `);

    // Quality Ratings
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "quality_ratings" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "supplier_id" uuid NOT NULL,
        "supplier_name" varchar(300) NOT NULL,
        "category_id" uuid NOT NULL,
        "category_name" varchar(100) NOT NULL,
        "score" decimal(5, 2) NOT NULL,
        "max_score" decimal(5, 2) NOT NULL DEFAULT 100,
        "rating_period" varchar(20) NOT NULL,
        "factors" jsonb NOT NULL DEFAULT '{}',
        "status" varchar(50) NOT NULL DEFAULT 'active',
        "metadata" jsonb NOT NULL DEFAULT '{}',
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_ratings_org_supplier" ON "quality_ratings" ("organization_id", "supplier_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_ratings_category" ON "quality_ratings" ("category_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_quality_ratings_period" ON "quality_ratings" ("organization_id", "rating_period")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "quality_ratings"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "quality_rating_categories"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "quality_control_charts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "quality_measurements"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "quality_certifications"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "quality_control_plans"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "quality_incidents"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "quality_predictions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "quality_dashboards"`);
  }
}