import { MigrationInterface, QueryRunner } from 'typeorm';

export class AiModelRegistryExtendedSchema1698854400000 implements MigrationInterface {
  name = 'AiModelRegistryExtendedSchema1698854400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Model Monitoring Config
    await queryRunner.query(`
      CREATE TABLE "model_monitoring_config" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "organization_id" UUID NOT NULL,
        "model_id" UUID NOT NULL,
        "data_types" TEXT NOT NULL,
        "status" VARCHAR(255) NOT NULL DEFAULT 'active',
        "aggregation_mode" VARCHAR(255) NOT NULL DEFAULT 'real_time',
        "sampling_rate" INTEGER,
        "alerting_config" JSONB,
        "custom_metrics" TEXT,
        "last_check_at" TIMESTAMP,
        "next_check_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_model_monitoring_config" PRIMARY KEY ("id"),
        CONSTRAINT "FK_model_monitoring_config_organization" FOREIGN KEY ("organization_id") REFERENCES "Organization"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_model_monitoring_config_model" FOREIGN KEY ("model_id") REFERENCES "ai_model"("id") ON DELETE CASCADE
      )
    `);

    // Model Performance Snapshots
    await queryRunner.query(`
      CREATE TABLE "model_performance_snapshot" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "organization_id" UUID NOT NULL,
        "model_id" UUID NOT NULL,
        "timestamp" TIMESTAMP NOT NULL,
        "metrics" JSONB NOT NULL,
        "data_drift_metrics" JSONB,
        "input_features" JSONB,
        "error_samples" TEXT,
        "sample_count" INTEGER,
        "created_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_model_performance_snapshot" PRIMARY KEY ("id"),
        CONSTRAINT "FK_performance_snapshot_organization" FOREIGN KEY ("organization_id") REFERENCES "Organization"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_performance_snapshot_model" FOREIGN KEY ("model_id") REFERENCES "ai_model"("id") ON DELETE CASCADE
      )
    `);

    // Model Retraining Jobs
    await queryRunner.query(`
      CREATE TABLE "model_retraining_job" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "organization_id" UUID NOT NULL,
        "model_id" UUID NOT NULL,
        "parent_job_id" UUID,
        "trigger_type" VARCHAR(255) NOT NULL,
        "status" VARCHAR(255) NOT NULL,
        "strategy" VARCHAR(255) NOT NULL,
        "trigger_config" JSONB,
        "data_config" JSONB,
        "hyperparameters" JSONB,
        "priority" INTEGER NOT NULL DEFAULT 5,
        "scheduled_at" TIMESTAMP,
        "started_at" TIMESTAMP,
        "completed_at" TIMESTAMP,
        "error_message" TEXT,
        "result" JSONB,
        "allocated_resources" JSONB,
        "retry_count" INTEGER DEFAULT 0,
        "max_retries" INTEGER DEFAULT 3,
        "estimated_duration_minutes" INTEGER,
        "created_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_model_retraining_job" PRIMARY KEY ("id"),
        CONSTRAINT "FK_retraining_job_organization" FOREIGN KEY ("organization_id") REFERENCES "Organization"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_retraining_job_model" FOREIGN KEY ("model_id") REFERENCES "ai_model"("id") ON DELETE CASCADE
      )
    `);

    // Auto Retrain Policy
    await queryRunner.query(`
      CREATE TABLE "model_auto_retrain_policy" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "organization_id" UUID NOT NULL,
        "model_id" UUID NOT NULL,
        "enabled" BOOLEAN NOT NULL DEFAULT true,
        "conditions" JSONB NOT NULL,
        "training_config" JSONB NOT NULL,
        "cost_constraints" JSONB,
        "notification_config" JSONB,
        "cooldown_hours" INTEGER NOT NULL DEFAULT 24,
        "last_triggered_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_model_auto_retrain_policy" PRIMARY KEY ("id"),
        CONSTRAINT "FK_policy_organization" FOREIGN KEY ("organization_id") REFERENCES "Organization"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_policy_model" FOREIGN KEY ("model_id") REFERENCES "ai_model"("id") ON DELETE CASCADE
      )
    `);

    // Model Governance Requirements
    await queryRunner.query(`
      CREATE TABLE "model_governance_requirement" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "organization_id" UUID NOT NULL,
        "model_id" UUID NOT NULL,
        "compliance_frameworks" TEXT NOT NULL,
        "risk_level" VARCHAR(255) NOT NULL,
        "fairness_requirements" JSONB,
        "explainability_config" JSONB,
        "security_requirements" JSONB,
        "requires_manual_approval" BOOLEAN NOT NULL DEFAULT false,
        "approval_workflow" JSONB,
        "custom_requirements" JSONB,
        "created_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_governance_requirement" PRIMARY KEY ("id"),
        CONSTRAINT "FK_gov_organization" FOREIGN KEY ("organization_id") REFERENCES "Organization"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_gov_model" FOREIGN KEY ("model_id") REFERENCES "ai_model"("id") ON DELETE CASCADE
      )
    `);

    // Model Compliance Audits
    await queryRunner.query(`
      CREATE TABLE "model_compliance_audit" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "organization_id" UUID NOT NULL,
        "model_id" UUID NOT NULL,
        "audit_type" VARCHAR(255) NOT NULL,
        "audit_date" TIMESTAMP NOT NULL,
        "assessed_risk_level" VARCHAR(255),
        "audit_results" JSONB NOT NULL,
        "overall_compliance_status" VARCHAR(255) NOT NULL DEFAULT 'low',
        "auditor_name" TEXT,
        "auditor_notes" TEXT,
        "next_audit_due" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_compliance_audit" PRIMARY KEY ("id"),
        CONSTRAINT "FK_audit_organization" FOREIGN KEY ("organization_id") REFERENCES "Organization"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_audit_model" FOREIGN KEY ("model_id") REFERENCES "ai_model"("id") ON DELETE CASCADE
      )
    `);

    // Model Access Logs
    await queryRunner.query(`
      CREATE TABLE "model_access_log" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "organization_id" UUID NOT NULL,
        "model_id" UUID NOT NULL,
        "user_id" UUID NOT NULL,
        "action" TEXT NOT NULL,
        "resource_id" TEXT,
        "request_payload" JSONB,
        "response_metadata" JSONB,
        "ip_address" VARCHAR(45),
        "user_agent" TEXT,
        "session_id" TEXT,
        "access_time" TIMESTAMP NOT NULL,
        "duration_ms" INTEGER,
        "success" BOOLEAN NOT NULL DEFAULT true,
        "error_message" TEXT,
        "created_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_access_log" PRIMARY KEY ("id"),
        CONSTRAINT "FK_access_organization" FOREIGN KEY ("organization_id") REFERENCES "Organization"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_access_model" FOREIGN KEY ("model_id") REFERENCES "ai_model"("id") ON DELETE CASCADE
      )
    `);

    // Model Cost Tracking
    await queryRunner.query(`
      CREATE TABLE "model_cost" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "organization_id" UUID NOT NULL,
        "model_id" UUID NOT NULL,
        "cost_type" VARCHAR(255) NOT NULL,
        "amount_usd" DECIMAL(15, 6) NOT NULL,
        "quantity" DECIMAL(15, 2),
        "unit" TEXT,
        "resource_id" TEXT,
        "resource_type" TEXT,
        "period_start" TIMESTAMP NOT NULL,
        "period_end" TIMESTAMP NOT NULL,
        "cost_breakdown" JSONB,
        "billing_provider" TEXT,
        "invoice_id" TEXT,
        "metadata" JSONB,
        "created_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_model_cost" PRIMARY KEY ("id"),
        CONSTRAINT "FK_cost_organization" FOREIGN KEY ("organization_id") REFERENCES "Organization"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_cost_model" FOREIGN KEY ("model_id") REFERENCES "ai_model"("id") ON DELETE CASCADE
      )
    `);

    // Cost Optimization Recommendations
    await queryRunner.query(`
      CREATE TABLE "cost_optimization_recommendation" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "organization_id" UUID NOT NULL,
        "model_id" UUID NOT NULL,
        "recommendation_type" TEXT NOT NULL,
        "category" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "description" TEXT NOT NULL,
        "potential_savings_usd" DECIMAL(15, 6) NOT NULL,
        "current_cost_usd" DECIMAL(15, 6) NOT NULL,
        "recommendation" JSONB NOT NULL,
        "constraints" JSONB,
        "affected_cost_types" TEXT NOT NULL,
        "status" VARCHAR(255) NOT NULL DEFAULT 'pending',
        "created_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_cost_recommendation" PRIMARY KEY ("id"),
        CONSTRAINT "FK_rec_organization" FOREIGN KEY ("organization_id") REFERENCES "Organization"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_rec_model" FOREIGN KEY ("model_id") REFERENCES "ai_model"("id") ON DELETE CASCADE
      )
    `);

    // Model Pricing Tiers
    await queryRunner.query(`
      CREATE TABLE "model_pricing_tier" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "organization_id" UUID NOT NULL,
        "model_id" UUID NOT NULL,
        "tier_name" TEXT,
        "pricing_model" TEXT NOT NULL,
        "pricing_config" JSONB NOT NULL,
        "is_default" BOOLEAN NOT NULL DEFAULT false,
        "effective_from" TIMESTAMP,
        "effective_to" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_pricing_tier" PRIMARY KEY ("id"),
        CONSTRAINT "FK_pricing_organization" FOREIGN KEY ("organization_id") REFERENCES "Organization"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_pricing_model" FOREIGN KEY ("model_id") REFERENCES "ai_model"("id") ON DELETE CASCADE
      )
    `);

    // Create indexes
    await queryRunner.query(`
      CREATE INDEX "IDX_model_monitoring_config_org_model" ON "model_monitoring_config" ("organization_id", "model_id");
      CREATE INDEX "IDX_model_performance_snapshot_org_model_ts" ON "model_performance_snapshot" ("organization_id", "model_id", "timestamp");
      CREATE INDEX "IDX_model_retraining_job_org_model_status" ON "model_retraining_job" ("organization_id", "model_id", "status");
      CREATE INDEX "IDX_model_governance_org_model" ON "model_governance_requirement" ("organization_id", "model_id");
      CREATE INDEX "IDX_model_cost_org_model_type_period" ON "model_cost" ("organization_id", "model_id", "cost_type", "period_start");
      CREATE INDEX "IDX_cost_recommendation_org_status" ON "cost_optimization_recommendation" ("organization_id", "status");
      CREATE INDEX "IDX_pricing_tier_org_model_default" ON "model_pricing_tier" ("organization_id", "model_id", "is_default");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_model_monitoring_config_org_model"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_model_performance_snapshot_org_model_ts"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_model_retraining_job_org_model_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_model_governance_org_model"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_model_cost_org_model_type_period"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_cost_recommendation_org_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_pricing_tier_org_model_default"`);

    await queryRunner.query(`DROP TABLE "model_pricing_tier"`);
    await queryRunner.query(`DROP TABLE "cost_optimization_recommendation"`);
    await queryRunner.query(`DROP TABLE "model_cost"`);
    await queryRunner.query(`DROP TABLE "model_access_log"`);
    await queryRunner.query(`DROP TABLE "model_compliance_audit"`);
    await queryRunner.query(`DROP TABLE "model_governance_requirement"`);
    await queryRunner.query(`DROP TABLE "model_auto_retrain_policy"`);
    await queryRunner.query(`DROP TABLE "model_retraining_job"`);
    await queryRunner.query(`DROP TABLE "model_performance_snapshot"`);
    await queryRunner.query(`DROP TABLE "model_monitoring_config"`);
  }
}