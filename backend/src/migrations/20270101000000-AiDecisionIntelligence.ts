import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * AI Decision Intelligence Hub — additive, idempotent migration for PostgreSQL.
 *
 * Creates the eight tables that back the cross-module decision intelligence
 * ecosystem: decision models, decision contexts, decision outcomes, intelligence
 * insights, scenario simulations, optimization jobs, cross-module signals and
 * the decision audit trail.
 */
export class AiDecisionIntelligence20270101000000 implements MigrationInterface {
  name = 'AiDecisionIntelligence20270101000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';

    // ==================== ai_decision_models ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_decision_models" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "name" varchar(255) NOT NULL,
        "description" text,
        "type" varchar(50) NOT NULL,
        "provider" varchar(50) NOT NULL DEFAULT 'internal',
        "model_id" varchar(255),
        "version" varchar(50) NOT NULL DEFAULT '1.0.0',
        "status" varchar(50) NOT NULL DEFAULT 'draft',
        "config" jsonb,
        "hyperparameters" jsonb,
        "training_config" jsonb,
        "deployment" jsonb,
        "monitoring" jsonb,
        "pricing" jsonb,
        "limits" jsonb,
        "metadata" jsonb,
        "evaluation" jsonb,
        "created_by" uuid NOT NULL,
        "updated_by" uuid,
        "tags" text[] DEFAULT '{}',
        "permissions" jsonb,
        "inference_count" bigint NOT NULL DEFAULT 0,
        "tokens_processed" bigint NOT NULL DEFAULT 0,
        "error_count" integer NOT NULL DEFAULT 0,
        "last_inference_at" timestamptz,
        "deployed_at" timestamptz,
        "last_error" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adm_org_status" ON "ai_decision_models" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adm_org_type" ON "ai_decision_models" ("organization_id", "type")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adm_org_deployed" ON "ai_decision_models" ("organization_id", "deployed_at")`);

    // ==================== ai_decision_contexts ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_decision_contexts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "model_id" uuid,
        "type" varchar(50) NOT NULL,
        "status" varchar(50) NOT NULL DEFAULT 'pending',
        "title" varchar(500) NOT NULL,
        "description" text,
        "urgency" varchar(50) NOT NULL DEFAULT 'medium',
        "reference_id" uuid,
        "reference_type" varchar(100),
        "context_data" jsonb,
        "objectives" jsonb,
        "constraints" jsonb,
        "created_by" uuid NOT NULL,
        "assigned_to" uuid,
        "due_date" timestamptz,
        "completed_at" timestamptz,
        "metadata" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adc_org_status" ON "ai_decision_contexts" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adc_org_type" ON "ai_decision_contexts" ("organization_id", "type")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adc_org_created" ON "ai_decision_contexts" ("organization_id", "created_at")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adc_model_status" ON "ai_decision_contexts" ("model_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adc_reference" ON "ai_decision_contexts" ("reference_id", "reference_type")`);

    // ==================== ai_decision_outcomes ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_decision_outcomes" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "context_id" uuid NOT NULL,
        "model_id" uuid,
        "status" varchar(50) NOT NULL DEFAULT 'generated',
        "options" jsonb NOT NULL,
        "recommendation" jsonb,
        "implementation" jsonb,
        "generated_by" uuid NOT NULL,
        "reviewed_by" uuid,
        "reviewed_at" timestamptz,
        "review_comments" text,
        "approved_by" uuid,
        "approved_at" timestamptz,
        "audit_trail" jsonb DEFAULT '[]',
        "execution_time_ms" integer,
        "tokens_used" integer,
        "cost" decimal(12,4),
        "metadata" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "fk_outcomes_context" FOREIGN KEY ("context_id") REFERENCES "ai_decision_contexts"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_ado_org_status" ON "ai_decision_outcomes" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_ado_org_context" ON "ai_decision_outcomes" ("organization_id", "context_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_ado_org_model" ON "ai_decision_outcomes" ("organization_id", "model_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_ado_org_created" ON "ai_decision_outcomes" ("organization_id", "created_at")`);

    // ==================== ai_intelligence_insights ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_intelligence_insights" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "type" varchar(50) NOT NULL,
        "severity" varchar(50) NOT NULL DEFAULT 'medium',
        "status" varchar(50) NOT NULL DEFAULT 'new',
        "source" varchar(50) NOT NULL DEFAULT 'ai_model',
        "source_model_id" uuid,
        "source_rule_id" uuid,
        "title" varchar(500) NOT NULL,
        "description" text NOT NULL,
        "summary" text,
        "entity_type" varchar(100),
        "entity_id" uuid,
        "related_entities" jsonb,
        "evidence" jsonb,
        "actions" jsonb DEFAULT '[]',
        "impact" jsonb,
        "confidence" decimal(4,3) NOT NULL DEFAULT 0.5,
        "tags" text[] DEFAULT '{}',
        "acknowledged_by" uuid,
        "acknowledged_at" timestamptz,
        "assigned_to" uuid,
        "resolved_by" uuid,
        "resolved_at" timestamptz,
        "resolution_notes" text,
        "dismissed_by" uuid,
        "dismissed_at" timestamptz,
        "dismissal_reason" text,
        "metadata" jsonb,
        "expires_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_aii_org_status" ON "ai_intelligence_insights" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_aii_org_type" ON "ai_intelligence_insights" ("organization_id", "type")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_aii_org_severity" ON "ai_intelligence_insights" ("organization_id", "severity")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_aii_org_source" ON "ai_intelligence_insights" ("organization_id", "source")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_aii_org_created" ON "ai_intelligence_insights" ("organization_id", "created_at")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_aii_entity" ON "ai_intelligence_insights" ("entity_type", "entity_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_aii_status_sev_created" ON "ai_intelligence_insights" ("status", "severity", "created_at")`);

    // ==================== ai_scenario_simulations ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_scenario_simulations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "model_id" uuid,
        "type" varchar(50) NOT NULL,
        "status" varchar(50) NOT NULL DEFAULT 'draft',
        "name" varchar(255) NOT NULL,
        "description" text,
        "parameters" jsonb NOT NULL,
        "results" jsonb,
        "comparison" jsonb,
        "created_by" uuid NOT NULL,
        "started_at" timestamptz,
        "completed_at" timestamptz,
        "error_message" text,
        "progress" integer NOT NULL DEFAULT 0,
        "current_iteration" integer NOT NULL DEFAULT 0,
        "tags" text[] DEFAULT '{}',
        "metadata" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_ass_org_status" ON "ai_scenario_simulations" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_ass_org_type" ON "ai_scenario_simulations" ("organization_id", "type")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_ass_org_model" ON "ai_scenario_simulations" ("organization_id", "model_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_ass_org_created" ON "ai_scenario_simulations" ("organization_id", "created_at")`);

    // ==================== ai_optimization_jobs ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_optimization_jobs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "model_id" uuid,
        "type" varchar(50) NOT NULL,
        "domain" varchar(50) NOT NULL,
        "status" varchar(50) NOT NULL DEFAULT 'draft',
        "name" varchar(255) NOT NULL,
        "description" text,
        "problem" jsonb NOT NULL,
        "results" jsonb,
        "solver_config" jsonb,
        "created_by" uuid NOT NULL,
        "started_at" timestamptz,
        "completed_at" timestamptz,
        "error_message" text,
        "progress" integer NOT NULL DEFAULT 0,
        "current_iteration" integer NOT NULL DEFAULT 0,
        "best_objective" decimal(20,6),
        "tags" text[] DEFAULT '{}',
        "metadata" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_aop_org_status" ON "ai_optimization_jobs" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_aop_org_type" ON "ai_optimization_jobs" ("organization_id", "type")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_aop_org_domain" ON "ai_optimization_jobs" ("organization_id", "domain")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_aop_org_model" ON "ai_optimization_jobs" ("organization_id", "model_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_aop_org_created" ON "ai_optimization_jobs" ("organization_id", "created_at")`);

    // ==================== ai_cross_module_signals ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_cross_module_signals" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "source_module" varchar(50) NOT NULL,
        "source_entity_type" varchar(100),
        "source_entity_id" uuid,
        "signal_type" varchar(50) NOT NULL,
        "priority" varchar(50) NOT NULL DEFAULT 'medium',
        "status" varchar(50) NOT NULL DEFAULT 'new',
        "title" varchar(500) NOT NULL,
        "description" text,
        "payload" jsonb,
        "correlations" jsonb DEFAULT '[]',
        "enrichments" jsonb DEFAULT '[]',
        "routing" jsonb DEFAULT '[]',
        "correlation_id" uuid,
        "parent_signal_id" uuid,
        "tags" text[] DEFAULT '{}',
        "metadata" jsonb,
        "processed_at" timestamptz,
        "acted_upon_at" timestamptz,
        "dismissed_at" timestamptz,
        "dismissed_by" uuid,
        "dismissal_reason" text,
        "expires_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_acs_org_status" ON "ai_cross_module_signals" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_acs_org_source" ON "ai_cross_module_signals" ("organization_id", "source_module")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_acs_org_type" ON "ai_cross_module_signals" ("organization_id", "signal_type")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_acs_org_priority" ON "ai_cross_module_signals" ("organization_id", "priority")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_acs_org_entity" ON "ai_cross_module_signals" ("organization_id", "source_entity_type", "source_entity_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_acs_org_created" ON "ai_cross_module_signals" ("organization_id", "created_at")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_acs_correlation" ON "ai_cross_module_signals" ("correlation_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_acs_status_prio_created" ON "ai_cross_module_signals" ("status", "priority", "created_at")`);

    // ==================== ai_decision_audit_logs ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_decision_audit_logs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "event_type" varchar(50) NOT NULL,
        "severity" varchar(50) NOT NULL DEFAULT 'info',
        "user_id" uuid,
        "title" varchar(500) NOT NULL,
        "description" text,
        "context" jsonb,
        "metadata" jsonb,
        "correlation_id" uuid,
        "resource_type" varchar(100),
        "resource_id" uuid,
        "tags" text[] DEFAULT '{}',
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adl_org_event" ON "ai_decision_audit_logs" ("organization_id", "event_type")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adl_org_created" ON "ai_decision_audit_logs" ("organization_id", "created_at")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adl_org_user" ON "ai_decision_audit_logs" ("organization_id", "user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adl_org_resource" ON "ai_decision_audit_logs" ("organization_id", "resource_type", "resource_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adl_org_correlation" ON "ai_decision_audit_logs" ("organization_id", "correlation_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adl_event_created" ON "ai_decision_audit_logs" ("event_type", "created_at")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adl_severity_created" ON "ai_decision_audit_logs" ("severity", "created_at")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_decision_audit_logs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_cross_module_signals"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_optimization_jobs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_scenario_simulations"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_intelligence_insights"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_decision_outcomes"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_decision_contexts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_decision_models"`);
  }
}