import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMultiCloudEntities1701501000000 implements MigrationInterface {
  name = 'AddMultiCloudEntities1701501000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Cloud Providers Table
    await queryRunner.query(`
      CREATE TABLE "cloud_providers" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "provider_type" varchar NOT NULL,
        "name" varchar NOT NULL,
        "account_id" varchar NOT NULL,
        "credentials" jsonb NOT NULL,
        "region_config" jsonb,
        "networking" jsonb,
        "compute_config" jsonb,
        "storage_config" jsonb,
        "labels" jsonb,
        "status" varchar NOT NULL DEFAULT 'active',
        "last_health_check" timestamp,
        "health_status" jsonb,
        "cost_savings_percent" integer DEFAULT 0,
        "capabilities" jsonb,
        "constraints" jsonb,
        "created_at" timestamp DEFAULT now(),
        "updated_at" timestamp DEFAULT now()
      )
    `);

    // Deployment Strategies Table
    await queryRunner.query(`
      CREATE TABLE "deployment_strategies" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "strategy_type" varchar NOT NULL,
        "status" varchar NOT NULL DEFAULT 'planning',
        "name" varchar NOT NULL,
        "description" text,
        "workloads" jsonb NOT NULL,
        "target_providers" jsonb NOT NULL,
        "auto_scaling" jsonb NOT NULL,
        "failover_config" jsonb NOT NULL,
        "cost_optimization" jsonb NOT NULL,
        "compliance" jsonb,
        "monitoring" jsonb NOT NULL,
        "rollback_config" jsonb,
        "retry_count" integer DEFAULT 0,
        "started_at" timestamp,
        "completed_at" timestamp,
        "execution_time_ms" integer,
        "current_step" varchar,
        "error_message" text,
        "created_at" timestamp DEFAULT now(),
        "updated_at" timestamp DEFAULT now(),
        "provider_id" uuid
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_cloud_providers_org_id" ON "cloud_providers" ("organization_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_deployment_strategies_org_id_status" ON "deployment_strategies" ("organization_id", "status")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "deployment_strategies"');
    await queryRunner.query('DROP TABLE "cloud_providers"');
  }
}