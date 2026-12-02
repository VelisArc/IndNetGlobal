import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * ML Feature Store: governed feature definitions, online feature values,
 * training datasets, a model registry with stage transitions and experiment
 * tracking. Additive-only; SQLite relies on entity synchronize.
 */
export class MLFeatureStore20261219020000 implements MigrationInterface {
  name = 'MLFeatureStore20261219020000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ml_feature_definitions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(200) NOT NULL,
        version varchar(50) NOT NULL,
        description text,
        feature_type varchar(40) NOT NULL,
        entity_type varchar(100),
        status varchar(30) NOT NULL DEFAULT 'draft',
        transformation jsonb NOT NULL DEFAULT '{}',
        schema jsonb,
        statistics jsonb,
        lineage jsonb,
        usage_count integer NOT NULL DEFAULT 0,
        last_computed_at timestamptz,
        serving_mode varchar(20) NOT NULL DEFAULT 'batch',
        created_by_id uuid NOT NULL,
        tags jsonb,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_ml_feature_org_name_version ON ml_feature_definitions (organization_id, name, version)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_ml_feature_org_status ON ml_feature_definitions (organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ml_feature_values (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        feature_id uuid NOT NULL,
        entity_id varchar(200) NOT NULL,
        value jsonb NOT NULL,
        computed_at timestamptz NOT NULL DEFAULT NOW(),
        expires_at timestamptz,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_ml_feature_value_org_feature_entity ON ml_feature_values (organization_id, feature_id, entity_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_ml_feature_value_org_feature_computed ON ml_feature_values (organization_id, feature_id, computed_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ml_training_datasets (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(200) NOT NULL,
        version varchar(50) NOT NULL,
        description text,
        feature_ids jsonb NOT NULL DEFAULT '[]',
        entity_type varchar(100),
        filters jsonb NOT NULL DEFAULT '{}',
        status varchar(20) NOT NULL DEFAULT 'building',
        statistics jsonb,
        storage_path varchar(500),
        size_bytes integer NOT NULL DEFAULT 0,
        checksum varchar(100),
        created_by_id uuid NOT NULL,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_ml_dataset_org_name_version ON ml_training_datasets (organization_id, name, version)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_ml_dataset_org_status ON ml_training_datasets (organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ml_model_registry (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(200) NOT NULL,
        version varchar(50) NOT NULL,
        description text,
        framework varchar(100) NOT NULL,
        model_type varchar(100) NOT NULL,
        dataset_id uuid,
        feature_ids jsonb,
        stage varchar(30) NOT NULL DEFAULT 'development',
        metrics jsonb,
        parameters jsonb,
        artifacts jsonb,
        deployed_at timestamptz,
        deployed_by_id uuid,
        drift_config jsonb,
        metadata jsonb,
        created_by_id uuid NOT NULL,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_ml_model_org_name_version ON ml_model_registry (organization_id, name, version)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_ml_model_org_stage ON ml_model_registry (organization_id, stage)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ml_experiment_runs (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(200) NOT NULL,
        model_id uuid,
        status varchar(20) NOT NULL DEFAULT 'running',
        parameters jsonb,
        metrics jsonb,
        tags jsonb,
        notes text,
        duration_seconds integer NOT NULL DEFAULT 0,
        started_at timestamptz,
        ended_at timestamptz,
        created_by_id uuid NOT NULL,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_ml_run_org_model ON ml_experiment_runs (organization_id, model_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_ml_run_org_status ON ml_experiment_runs (organization_id, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS ml_experiment_runs`);
    await runner.query(`DROP TABLE IF EXISTS ml_model_registry`);
    await runner.query(`DROP TABLE IF EXISTS ml_training_datasets`);
    await runner.query(`DROP TABLE IF EXISTS ml_feature_values`);
    await runner.query(`DROP TABLE IF EXISTS ml_feature_definitions`);
  }
}