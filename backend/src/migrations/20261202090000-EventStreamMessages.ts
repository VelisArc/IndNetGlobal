import { MigrationInterface, QueryRunner } from 'typeorm';

export class EventStreamMessages20261202090000 implements MigrationInterface {
  name = 'EventStreamMessages20261202090000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "event_stream_messages" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "stream_id" uuid NOT NULL REFERENCES "event_streams"("id") ON DELETE CASCADE,
        "topic_id" uuid NOT NULL REFERENCES "event_stream_topics"("id") ON DELETE CASCADE,
        "partition" integer NOT NULL,
        "offset" bigint NOT NULL,
        "key" text,
        "value" jsonb NOT NULL,
        "headers" jsonb,
        "published_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "uq_event_stream_messages_topic_partition_offset" UNIQUE ("topic_id", "partition", "offset")
      )
    `);
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_event_stream_messages_org_published" ON "event_stream_messages" ("organization_id", "published_at")');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS "event_stream_messages"');
  }
}
