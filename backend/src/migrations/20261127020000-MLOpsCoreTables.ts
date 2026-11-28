import { MigrationInterface, QueryRunner } from 'typeorm';

export class MLOpsCoreTables20261127020000 implements MigrationInterface {
  name = 'MLOpsCoreTables20261127020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS mlops_experiments (
        id VARCHAR(100) PRIMARY KEY,
        organization_id UUID NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        artifact_location TEXT NOT NULL,
        tags JSONB NOT NULL DEFAULT '{}',
        created_by UUID NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_mlops_experiments_org_created ON mlops_experiments (organization_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS mlops_models (
        id VARCHAR(100) PRIMARY KEY,
        organization_id UUID NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        model_type VARCHAR(100) NOT NULL,
        tags JSONB NOT NULL DEFAULT '[]',
        created_by UUID NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        owner_team VARCHAR(255),
        labels JSONB NOT NULL DEFAULT '{}',
        latest_version VARCHAR(100),
        production_version VARCHAR(100),
        staging_version VARCHAR(100)
      );
      CREATE INDEX IF NOT EXISTS idx_mlops_models_org_created ON mlops_models (organization_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS mlops_runs (
        id VARCHAR(100) PRIMARY KEY,
        experiment_id VARCHAR(100) NOT NULL REFERENCES mlops_experiments(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        status VARCHAR(32) NOT NULL,
        start_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        end_time TIMESTAMPTZ,
        artifacts_uri TEXT NOT NULL DEFAULT '',
        parameters JSONB NOT NULL DEFAULT '{}',
        metrics JSONB NOT NULL DEFAULT '{}',
        tags JSONB NOT NULL DEFAULT '{}',
        user_id UUID NOT NULL,
        parent_run_id VARCHAR(100)
      );
      CREATE INDEX IF NOT EXISTS idx_mlops_runs_experiment_start ON mlops_runs (experiment_id, start_time DESC);

      CREATE TABLE IF NOT EXISTS mlops_metric_history (
        id BIGSERIAL PRIMARY KEY,
        run_id VARCHAR(100) NOT NULL REFERENCES mlops_runs(id) ON DELETE CASCADE,
        metric_name VARCHAR(255) NOT NULL,
        value DOUBLE PRECISION NOT NULL,
        step INTEGER NOT NULL DEFAULT 0,
        timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_mlops_metric_history_run_metric ON mlops_metric_history (run_id, metric_name, step);

      CREATE TABLE IF NOT EXISTS mlops_model_versions (
        id VARCHAR(100) PRIMARY KEY,
        model_id VARCHAR(100) NOT NULL REFERENCES mlops_models(id) ON DELETE CASCADE,
        version VARCHAR(100) NOT NULL,
        stage VARCHAR(32) NOT NULL DEFAULT 'none',
        model_type VARCHAR(100) NOT NULL,
        artifact_uri TEXT NOT NULL,
        run_id VARCHAR(100),
        experiment_id VARCHAR(100),
        metrics JSONB NOT NULL DEFAULT '{}',
        params JSONB NOT NULL DEFAULT '{}',
        tags JSONB NOT NULL DEFAULT '{}',
        signature JSONB NOT NULL DEFAULT '{}',
        flavor JSONB NOT NULL DEFAULT '{}',
        size_bytes BIGINT NOT NULL DEFAULT 0,
        checksum VARCHAR(255) NOT NULL DEFAULT '',
        created_by UUID NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        description TEXT,
        aliases JSONB NOT NULL DEFAULT '[]',
        deployment_status JSONB,
        UNIQUE (model_id, version)
      );
      CREATE INDEX IF NOT EXISTS idx_mlops_model_versions_model_stage ON mlops_model_versions (model_id, stage, created_at DESC);

      CREATE TABLE IF NOT EXISTS mlops_deployments (
        id VARCHAR(100) PRIMARY KEY,
        model_version_id VARCHAR(100) NOT NULL REFERENCES mlops_model_versions(id) ON DELETE CASCADE,
        target VARCHAR(100) NOT NULL,
        name VARCHAR(255) NOT NULL,
        config JSONB NOT NULL DEFAULT '{}',
        status JSONB NOT NULL DEFAULT '{}',
        created_by UUID NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_mlops_deployments_version_created ON mlops_deployments (model_version_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS mlops_ab_tests (
        id VARCHAR(100) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        model_a_version_id VARCHAR(100) NOT NULL REFERENCES mlops_model_versions(id) ON DELETE CASCADE,
        model_b_version_id VARCHAR(100) NOT NULL REFERENCES mlops_model_versions(id) ON DELETE CASCADE,
        traffic_split JSONB NOT NULL DEFAULT '{}',
        start_time TIMESTAMPTZ,
        end_time TIMESTAMPTZ,
        status VARCHAR(32) NOT NULL DEFAULT 'draft',
        success_metrics JSONB NOT NULL DEFAULT '[]',
        minimum_sample_size INTEGER NOT NULL DEFAULT 1000,
        confidence_level DOUBLE PRECISION NOT NULL DEFAULT 0.95,
        created_by UUID NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS mlops_monitoring_configs (
        model_version_id VARCHAR(100) PRIMARY KEY REFERENCES mlops_model_versions(id) ON DELETE CASCADE,
        config JSONB NOT NULL DEFAULT '{}',
        created_by UUID NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS mlops_lineage (
        id BIGSERIAL PRIMARY KEY,
        model_version_id VARCHAR(100) NOT NULL REFERENCES mlops_model_versions(id) ON DELETE CASCADE,
        transformation JSONB NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mlops_lineage_version ON mlops_lineage (model_version_id);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS mlops_lineage;
      DROP TABLE IF EXISTS mlops_monitoring_configs;
      DROP TABLE IF EXISTS mlops_ab_tests;
      DROP TABLE IF EXISTS mlops_deployments;
      DROP TABLE IF EXISTS mlops_model_versions;
      DROP TABLE IF EXISTS mlops_metric_history;
      DROP TABLE IF EXISTS mlops_runs;
      DROP TABLE IF EXISTS mlops_models;
      DROP TABLE IF EXISTS mlops_experiments;
    `);
  }
}
