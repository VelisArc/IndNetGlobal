import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Reliability engineering — SLOs, error budget policies, blameless postmortems
 * and runbooks.
 *
 * Additive, idempotent migration. Creates the five tables that back the SRE
 * loop. Safe to re-run; never drops or renames existing objects.
 */
export class ReliabilityEngineering1701070000000 implements MigrationInterface {
  name = 'ReliabilityEngineering1701070000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const uuidDefault = isPostgres ? 'gen_random_uuid()' : '(lower(hex(randomblob(16))))';

    // ==================== reliability_slos ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "reliability_slos" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "service_name" varchar(120) NOT NULL,
        "sli_name" varchar(160) NOT NULL,
        "kind" varchar(20) NOT NULL,
        "window" varchar(20) NOT NULL,
        "comparison" varchar(10) NOT NULL DEFAULT 'lte',
        "aggregation" varchar(20) NOT NULL DEFAULT 'ratio',
        "target" decimal(12,6) NOT NULL,
        "good_events" integer NOT NULL DEFAULT 0,
        "total_events" integer NOT NULL DEFAULT 0,
        "error_budget_remaining" decimal(12,6) NOT NULL DEFAULT 0,
        "realised_value" decimal(12,6),
        "burn_rate" decimal(12,6) NOT NULL DEFAULT 0,
        "status" varchar(20) NOT NULL DEFAULT 'healthy',
        "last_alerted_at" timestamptz,
        "window_started_at" timestamptz,
        "last_evaluated_at" timestamptz,
        "description" varchar(500),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_reliability_slo_kind" CHECK ("kind" IN ('availability','latency','error_rate','throughput','saturation')),
        CONSTRAINT "chk_reliability_slo_window" CHECK ("window" IN ('1h','6h','24h','7d','28d','30d')),
        CONSTRAINT "chk_reliability_slo_status" CHECK ("status" IN ('healthy','at_risk','breached','frozen')),
        CONSTRAINT "chk_reliability_slo_events" CHECK ("good_events" <= "total_events")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_reliability_slo_service_window" ON "reliability_slos" ("organization_id", "service_name", "window")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reliability_slo_org_status" ON "reliability_slos" ("organization_id", "status")`,
    );

    // =============== reliability_error_budget_policies ===============
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "reliability_error_budget_policies" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "service_name" varchar(120) NOT NULL,
        "warn_burn_rate" decimal(12,6) NOT NULL DEFAULT 1,
        "freeze_burn_rate" decimal(12,6) NOT NULL DEFAULT 2,
        "escalate_burn_rate" decimal(12,6) NOT NULL DEFAULT 10,
        "warn_action" varchar(40) NOT NULL DEFAULT 'notify',
        "freeze_action" varchar(40) NOT NULL DEFAULT 'freeze_deploys',
        "escalate_action" varchar(40) NOT NULL DEFAULT 'open_incident',
        "active" boolean NOT NULL DEFAULT true,
        "notes" varchar(500),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_reliability_bp_thresholds" CHECK ("warn_burn_rate" <= "freeze_burn_rate" AND "freeze_burn_rate" <= "escalate_burn_rate")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_reliability_bp_org_service" ON "reliability_error_budget_policies" ("organization_id", "service_name")`,
    );

    // ==================== reliability_postmortems ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "reliability_postmortems" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "service_name" varchar(120) NOT NULL,
        "title" varchar(200) NOT NULL,
        "severity" varchar(10) NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'draft',
        "started_at" timestamptz NOT NULL,
        "detected_at" timestamptz NOT NULL,
        "mitigated_at" timestamptz,
        "resolved_at" timestamptz,
        "time_to_mitigate_minutes" integer,
        "time_to_resolve_minutes" integer,
        "customer_impact" varchar(500) NOT NULL,
        "timeline" text,
        "contributing_factors" text,
        "action_items" text,
        "what_went_well" text,
        "lessons_learned" text,
        "notes" varchar(1000),
        "published_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_reliability_pm_severity" CHECK ("severity" IN ('sev1','sev2','sev3','sev4')),
        CONSTRAINT "chk_reliability_pm_status" CHECK ("status" IN ('draft','review','approved','published','archived'))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reliability_pm_org_status" ON "reliability_postmortems" ("organization_id", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reliability_pm_org_severity" ON "reliability_postmortems" ("organization_id", "severity")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reliability_pm_org_detected" ON "reliability_postmortems" ("organization_id", "detected_at")`,
    );

    // ==================== reliability_runbooks ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "reliability_runbooks" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "service_name" varchar(120) NOT NULL,
        "name" varchar(120) NOT NULL,
        "description" text,
        "status" varchar(20) NOT NULL DEFAULT 'draft',
        "triggers" text,
        "steps" text,
        "on_call_roles" text,
        "execution_count" integer NOT NULL DEFAULT 0,
        "last_executed_at" timestamptz,
        "last_reviewed_at" timestamptz,
        "version" integer NOT NULL DEFAULT 1,
        "review_notes" varchar(500),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_reliability_rb_status" CHECK ("status" IN ('draft','active','deprecated'))
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_reliability_rb_org_name" ON "reliability_runbooks" ("organization_id", "name")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reliability_rb_org_service_status" ON "reliability_runbooks" ("organization_id", "service_name", "status")`,
    );

    // ================ reliability_runbook_executions ================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "reliability_runbook_executions" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "runbook_id" uuid NOT NULL,
        "trigger_signature" varchar(200),
        "incident_id" varchar(100),
        "status" varchar(20) NOT NULL DEFAULT 'running',
        "started_by" varchar(100),
        "started_at" timestamptz NOT NULL,
        "finished_at" timestamptz,
        "duration_minutes" integer,
        "step_outcomes" text,
        "summary" varchar(1000),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "fk_reliability_exec_runbook" FOREIGN KEY ("runbook_id") REFERENCES "reliability_runbooks"("id") ON DELETE CASCADE,
        CONSTRAINT "chk_reliability_exec_status" CHECK ("status" IN ('running','succeeded','failed','cancelled','partially_completed'))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reliability_exec_org_runbook" ON "reliability_runbook_executions" ("organization_id", "runbook_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reliability_exec_org_status" ON "reliability_runbook_executions" ("organization_id", "status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "reliability_runbook_executions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "reliability_runbooks"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "reliability_postmortems"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "reliability_error_budget_policies"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "reliability_slos"`);
  }
}