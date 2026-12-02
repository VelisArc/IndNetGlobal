import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Additive tables for three previously backend-less workspace surfaces:
 * favourites, FX management and feature flags/experiments.
 */
export class FavoritesFxAndExperiments20261211000000 implements MigrationInterface {
  name = 'FavoritesFxAndExperiments20261211000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS user_favorites (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        user_id uuid NOT NULL,
        product_id uuid NOT NULL,
        target_type varchar(24) NOT NULL DEFAULT 'product',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_user_favorites_target_type" CHECK (target_type = 'product')
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_user_favorites_org_user_product
        ON user_favorites (organization_id, user_id, product_id);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_user_favorites_org_user
        ON user_favorites (organization_id, user_id, created_at);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fx_rates (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        base_currency varchar(3) NOT NULL,
        quote_currency varchar(3) NOT NULL,
        rate decimal(20,8) NOT NULL,
        rate_type varchar(16) NOT NULL DEFAULT 'manual',
        source varchar(120) NOT NULL DEFAULT '',
        effective_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_fx_rates_positive" CHECK (rate > 0),
        CONSTRAINT "CHK_fx_rates_type" CHECK (rate_type IN ('manual','market','contract'))
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_fx_rates_org_pair
        ON fx_rates (organization_id, base_currency, quote_currency);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_fx_rates_org_pair
        ON fx_rates (organization_id, base_currency, quote_currency);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fx_conversions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        from_currency varchar(3) NOT NULL,
        to_currency varchar(3) NOT NULL,
        from_amount decimal(20,4) NOT NULL,
        to_amount decimal(20,4) NOT NULL,
        rate_used decimal(20,8) NOT NULL,
        rate_source varchar(24) NOT NULL DEFAULT 'stored_rate',
        created_by uuid,
        note text NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_fx_conversions_positive"
          CHECK (from_amount > 0 AND to_amount >= 0 AND rate_used > 0)
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_fx_conversions_org_created
        ON fx_conversions (organization_id, created_at);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fx_gain_loss (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        currency varchar(3) NOT NULL,
        accounting_period varchar(7) NOT NULL,
        realized_gain decimal(20,4) NOT NULL DEFAULT 0,
        unrealized_gain decimal(20,4) NOT NULL DEFAULT 0,
        notes text NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_fx_gain_loss_org_period_currency
        ON fx_gain_loss (organization_id, currency, accounting_period);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_fx_gain_loss_org_period
        ON fx_gain_loss (organization_id, accounting_period);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS feature_flags (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        flag_key varchar(120) NOT NULL,
        name varchar(200) NOT NULL,
        description text NOT NULL DEFAULT '',
        status varchar(16) NOT NULL DEFAULT 'disabled',
        rollout_percentage integer NOT NULL DEFAULT 100,
        allowed_roles text NOT NULL DEFAULT '[]',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_feature_flags_status" CHECK (status IN ('enabled','disabled')),
        CONSTRAINT "CHK_feature_flags_rollout"
          CHECK (rollout_percentage >= 0 AND rollout_percentage <= 100)
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_feature_flags_org_key
        ON feature_flags (organization_id, flag_key);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_feature_flags_org_status
        ON feature_flags (organization_id, status);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS feature_experiments (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        experiment_key varchar(120) NOT NULL,
        name varchar(200) NOT NULL,
        description text NOT NULL DEFAULT '',
        status varchar(16) NOT NULL DEFAULT 'draft',
        variants text NOT NULL DEFAULT '[]',
        allocation_percentage integer NOT NULL DEFAULT 100,
        started_at timestamp without time zone,
        ended_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_feature_experiments_status"
          CHECK (status IN ('draft','running','paused','completed','cancelled')),
        CONSTRAINT "CHK_feature_experiments_allocation"
          CHECK (allocation_percentage >= 0 AND allocation_percentage <= 100)
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_feature_experiments_org_key
        ON feature_experiments (organization_id, experiment_key);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_feature_experiments_org_status
        ON feature_experiments (organization_id, status);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS feature_experiment_events (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        experiment_id uuid,
        flag_key varchar(120) NOT NULL DEFAULT '',
        variant varchar(120) NOT NULL DEFAULT '',
        event_type varchar(60) NOT NULL,
        user_id uuid,
        org_context varchar(64) NOT NULL DEFAULT '',
        metadata text NOT NULL DEFAULT '{}',
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_feature_events_org_flag
        ON feature_experiment_events (organization_id, flag_key, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_feature_events_experiment
        ON feature_experiment_events (experiment_id, event_type);
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS feature_experiment_events`);
    await runner.query(`DROP TABLE IF EXISTS feature_experiments`);
    await runner.query(`DROP TABLE IF EXISTS feature_flags`);
    await runner.query(`DROP TABLE IF EXISTS fx_gain_loss`);
    await runner.query(`DROP TABLE IF EXISTS fx_conversions`);
    await runner.query(`DROP TABLE IF EXISTS fx_rates`);
    await runner.query(`DROP TABLE IF EXISTS user_favorites`);
  }
}
