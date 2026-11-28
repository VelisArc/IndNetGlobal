import { MigrationInterface, QueryRunner } from 'typeorm';

export class EventStreamingRuntimeFields20261127080000 implements MigrationInterface {
  name = 'EventStreamingRuntimeFields20261127080000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE IF EXISTS event_subscriptions
        ADD COLUMN IF NOT EXISTS event_stream_id UUID,
        ADD COLUMN IF NOT EXISTS filter_config JSONB,
        ADD COLUMN IF NOT EXISTS handler_config JSONB;

      ALTER TABLE IF EXISTS event_schemas
        ADD COLUMN IF NOT EXISTS event_stream_id UUID;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE IF EXISTS event_schemas
        DROP COLUMN IF EXISTS event_stream_id;

      ALTER TABLE IF EXISTS event_subscriptions
        DROP COLUMN IF EXISTS handler_config,
        DROP COLUMN IF EXISTS filter_config,
        DROP COLUMN IF EXISTS event_stream_id;
    `);
  }
}
