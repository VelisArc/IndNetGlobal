import { MigrationInterface, QueryRunner } from 'typeorm';

/** Adds tenant ownership to ML runs/deployments and the monitor alert switch. */
export class MLPipelineTenantScope20261127140000 implements MigrationInterface {
  name = 'MLPipelineTenantScope20261127140000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        IF to_regclass('ml_experiment_runs') IS NOT NULL THEN
          ALTER TABLE ml_experiment_runs
            ADD COLUMN IF NOT EXISTS "organizationId" uuid,
            ADD COLUMN IF NOT EXISTS "triggeredBy" uuid;
          IF to_regclass('ml_experiments') IS NOT NULL THEN
            UPDATE ml_experiment_runs r
              SET "organizationId" = e."organizationId"
              FROM ml_experiments e
              WHERE r."experimentId" = e.id
                AND r."organizationId" IS NULL;
          END IF;
        END IF;

        IF to_regclass('ml_deployments') IS NOT NULL THEN
          ALTER TABLE ml_deployments
            ADD COLUMN IF NOT EXISTS "organizationId" uuid;
          IF to_regclass('ml_model_versions') IS NOT NULL AND to_regclass('ml_models') IS NOT NULL THEN
            UPDATE ml_deployments d
              SET "organizationId" = m."organizationId"
              FROM ml_model_versions v
              JOIN ml_models m ON m.id = v."modelId"
              WHERE d."modelVersionId" = v.id
                AND d."organizationId" IS NULL;
          END IF;
        END IF;

        IF to_regclass('ml_model_monitors') IS NOT NULL THEN
          ALTER TABLE ml_model_monitors
            ADD COLUMN IF NOT EXISTS "alertingEnabled" boolean NOT NULL DEFAULT true;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        IF to_regclass('ml_model_monitors') IS NOT NULL THEN
          ALTER TABLE ml_model_monitors DROP COLUMN IF EXISTS "alertingEnabled";
        END IF;
        IF to_regclass('ml_deployments') IS NOT NULL THEN
          ALTER TABLE ml_deployments DROP COLUMN IF EXISTS "organizationId";
        END IF;
        IF to_regclass('ml_experiment_runs') IS NOT NULL THEN
          ALTER TABLE ml_experiment_runs
            DROP COLUMN IF EXISTS "triggeredBy",
            DROP COLUMN IF EXISTS "organizationId";
        END IF;
      END $$;
    `);
  }
}
