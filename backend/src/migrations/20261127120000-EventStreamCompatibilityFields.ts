import { MigrationInterface, QueryRunner } from 'typeorm';

export class EventStreamCompatibilityFields20261127120000 implements MigrationInterface {
  name = 'EventStreamCompatibilityFields20261127120000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('event_subscriptions') IS NOT NULL THEN
          ALTER TABLE event_subscriptions
            ALTER COLUMN "topicId" DROP NOT NULL,
            ALTER COLUMN "consumerGroup" DROP NOT NULL,
            ALTER COLUMN "subscriberId" DROP NOT NULL,
            ALTER COLUMN "subscriberName" DROP NOT NULL,
            ADD COLUMN IF NOT EXISTS name varchar(255),
            ADD COLUMN IF NOT EXISTS description text,
            ADD COLUMN IF NOT EXISTS subscription_type varchar(40),
            ADD COLUMN IF NOT EXISTS client_id varchar(255),
            ADD COLUMN IF NOT EXISTS processing_mode varchar(40) NOT NULL DEFAULT 'real_time',
            ADD COLUMN IF NOT EXISTS processing_config jsonb,
            ADD COLUMN IF NOT EXISTS output_config jsonb,
            ADD COLUMN IF NOT EXISTS scaling_config jsonb,
            ADD COLUMN IF NOT EXISTS monitoring_config jsonb,
            ADD COLUMN IF NOT EXISTS events_processed bigint NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS events_failed bigint NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS events_retried bigint NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS events_dead_lettered bigint NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS avg_processing_time_ms numeric(10, 2),
            ADD COLUMN IF NOT EXISTS p99_processing_time_ms numeric(10, 2),
            ADD COLUMN IF NOT EXISTS current_lag bigint NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS max_lag bigint NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS current_throughput_eps numeric(10, 2),
            ADD COLUMN IF NOT EXISTS last_event_at timestamptz,
            ADD COLUMN IF NOT EXISTS last_checkpoint_at timestamptz,
            ADD COLUMN IF NOT EXISTS last_error_message text;

          UPDATE event_subscriptions
            SET subscription_type = type::text
            WHERE subscription_type IS NULL;
        END IF;

        IF to_regclass('event_schemas') IS NOT NULL THEN
          ALTER TABLE event_schemas
            ADD COLUMN IF NOT EXISTS schema_definition text,
            ADD COLUMN IF NOT EXISTS schema_type varchar(40),
            ADD COLUMN IF NOT EXISTS documentation text,
            ADD COLUMN IF NOT EXISTS validation_rules jsonb,
            ADD COLUMN IF NOT EXISTS is_latest boolean NOT NULL DEFAULT true,
            ADD COLUMN IF NOT EXISTS previous_version_id uuid,
            ADD COLUMN IF NOT EXISTS is_deprecated boolean NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS deprecated_at timestamptz,
            ADD COLUMN IF NOT EXISTS deprecation_reason text,
            ADD COLUMN IF NOT EXISTS usage_stats jsonb;

          UPDATE event_schemas
            SET schema_definition = schema,
                schema_type = type::text
            WHERE schema_definition IS NULL OR schema_type IS NULL;

          UPDATE event_schemas older
            SET is_latest = false
            WHERE EXISTS (
              SELECT 1 FROM event_schemas newer
              WHERE newer.event_stream_id = older.event_stream_id
                AND newer.subject = older.subject
                AND newer.version > older.version
            );
        END IF;

        IF to_regtype('event_schemas_compatibility_enum') IS NOT NULL THEN
          ALTER TYPE event_schemas_compatibility_enum ADD VALUE IF NOT EXISTS 'BACKWARD_TRANSITIVE';
          ALTER TYPE event_schemas_compatibility_enum ADD VALUE IF NOT EXISTS 'FORWARD_TRANSITIVE';
          ALTER TYPE event_schemas_compatibility_enum ADD VALUE IF NOT EXISTS 'FULL_TRANSITIVE';
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('event_schemas') IS NOT NULL THEN
          ALTER TABLE event_schemas
            DROP COLUMN IF EXISTS usage_stats,
            DROP COLUMN IF EXISTS deprecation_reason,
            DROP COLUMN IF EXISTS deprecated_at,
            DROP COLUMN IF EXISTS is_deprecated,
            DROP COLUMN IF EXISTS previous_version_id,
            DROP COLUMN IF EXISTS is_latest,
            DROP COLUMN IF EXISTS validation_rules,
            DROP COLUMN IF EXISTS documentation,
            DROP COLUMN IF EXISTS schema_type,
            DROP COLUMN IF EXISTS schema_definition;
        END IF;

        IF to_regclass('event_subscriptions') IS NOT NULL THEN
          ALTER TABLE event_subscriptions
            DROP COLUMN IF EXISTS last_error_message,
            DROP COLUMN IF EXISTS last_checkpoint_at,
            DROP COLUMN IF EXISTS last_event_at,
            DROP COLUMN IF EXISTS current_throughput_eps,
            DROP COLUMN IF EXISTS max_lag,
            DROP COLUMN IF EXISTS current_lag,
            DROP COLUMN IF EXISTS p99_processing_time_ms,
            DROP COLUMN IF EXISTS avg_processing_time_ms,
            DROP COLUMN IF EXISTS events_dead_lettered,
            DROP COLUMN IF EXISTS events_retried,
            DROP COLUMN IF EXISTS events_failed,
            DROP COLUMN IF EXISTS events_processed,
            DROP COLUMN IF EXISTS monitoring_config,
            DROP COLUMN IF EXISTS scaling_config,
            DROP COLUMN IF EXISTS output_config,
            DROP COLUMN IF EXISTS processing_config,
            DROP COLUMN IF EXISTS processing_mode,
            DROP COLUMN IF EXISTS client_id,
            DROP COLUMN IF EXISTS subscription_type,
            DROP COLUMN IF EXISTS description,
            DROP COLUMN IF EXISTS name;
        END IF;
      END $$;
    `);
  }
}
