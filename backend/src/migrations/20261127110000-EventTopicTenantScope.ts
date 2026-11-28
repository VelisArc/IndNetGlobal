import { MigrationInterface, QueryRunner } from 'typeorm';

export class EventTopicTenantScope20261127110000 implements MigrationInterface {
  name = 'EventTopicTenantScope20261127110000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('event_topics') IS NOT NULL THEN
          ALTER TABLE event_topics
            ADD COLUMN IF NOT EXISTS organization_id UUID NULL;
          CREATE INDEX IF NOT EXISTS idx_event_topics_organization_id
            ON event_topics (organization_id);
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('event_topics') IS NOT NULL THEN
          DROP INDEX IF EXISTS idx_event_topics_organization_id;
          ALTER TABLE event_topics
            DROP COLUMN IF EXISTS organization_id;
        END IF;
      END $$;
    `);
  }
}
