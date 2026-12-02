import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Feature Flags & A/B Experiments: feature flags, experiments, experiment events.
 */
export class FeatureExperiments20261201110000 implements MigrationInterface {
  name = 'FeatureExperiments20261201110000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS feature_flags (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      flag_key varchar(100) NOT NULL,
      name varchar(200) NOT NULL,
      description text,
      status varchar(20) NOT NULL DEFAULT 'disabled',
      rollout_stage varchar(20) NOT NULL DEFAULT 'off',
      target_roles jsonb NOT NULL DEFAULT '[]'::jsonb,
      target_organizations jsonb NOT NULL DEFAULT '[]'::jsonb,
      rollout_rule text,
      is_permanent boolean NOT NULL DEFAULT false,
      expires_at timestamp,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_feature_flag_key" ON feature_flags (flag_key)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_feature_flag_status" ON feature_flags (status)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS experiments (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      name varchar(200) NOT NULL,
      hypothesis text,
      status varchar(20) NOT NULL DEFAULT 'draft',
      variants jsonb NOT NULL DEFAULT '{}'::jsonb,
      target_roles jsonb NOT NULL DEFAULT '[]'::jsonb,
      target_organizations jsonb NOT NULL DEFAULT '[]'::jsonb,
      traffic_percentage integer NOT NULL DEFAULT 100,
      metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
      started_at timestamp,
      ended_at timestamp,
      winner_variant text,
      conclusion text,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_experiment_status" ON experiments (status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_experiment_created" ON experiments (created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS experiment_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      experiment_id uuid NOT NULL,
      variant varchar(100) NOT NULL,
      user_id uuid NOT NULL,
      event_name varchar(100) NOT NULL,
      properties jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "FK_experiment_event_experiment" FOREIGN KEY (experiment_id) REFERENCES experiments(id) ON DELETE CASCADE
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_experiment_event_experiment" ON experiment_events (experiment_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_experiment_event_variant" ON experiment_events (experiment_id, variant)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_experiment_event_created" ON experiment_events (created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS experiment_events');
    await runner.query('DROP TABLE IF EXISTS experiments');
    await runner.query('DROP TABLE IF EXISTS feature_flags');
  }
}
