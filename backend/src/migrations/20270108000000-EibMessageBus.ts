import { MigrationInterface, QueryRunner } from 'typeorm';

/** Creates the persisted message bus, schema registry, routing, replay and DLQ tables. */
export class EibMessageBus20270108000000 implements MigrationInterface {
  name = 'EibMessageBus20270108000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;

    await queryRunner.query(`ALTER TABLE IF EXISTS integration_endpoints ADD COLUMN IF NOT EXISTS supports_encryption boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE IF EXISTS integration_endpoints ADD COLUMN IF NOT EXISTS requires_acknowledgment boolean NOT NULL DEFAULT false`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS eib_integration_messages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id varchar(255) NOT NULL,
        created_by_user_id uuid,
        topic varchar(200) NOT NULL,
        subject varchar(200),
        payload text NOT NULL,
        correlation_id varchar(100),
        causation_id varchar(100),
        message_type varchar(40) NOT NULL DEFAULT 'event',
        status varchar(20) NOT NULL DEFAULT 'pending',
        headers text,
        retry_count integer NOT NULL DEFAULT 0,
        max_retries integer NOT NULL DEFAULT 3,
        next_retry_at timestamp,
        delivered_at timestamp,
        consumed_at timestamp,
        consumed_by varchar(100),
        last_error text,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_messages_org_topic ON eib_integration_messages (organization_id, topic)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_messages_org_status ON eib_integration_messages (organization_id, status)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_messages_org_type ON eib_integration_messages (organization_id, message_type)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_messages_correlation ON eib_integration_messages (correlation_id)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_messages_causation ON eib_integration_messages (causation_id)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_messages_retry ON eib_integration_messages (next_retry_at)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_messages_created ON eib_integration_messages (created_at)`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS eib_message_schemas (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id varchar(255) NOT NULL,
        name varchar(200) NOT NULL,
        version varchar(20) NOT NULL,
        topic varchar(100),
        schema text NOT NULL,
        is_active boolean NOT NULL DEFAULT true,
        description varchar(200),
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_eib_schemas_org_name_version ON eib_message_schemas (organization_id, name, version)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_schemas_org_active ON eib_message_schemas (organization_id, is_active)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_schemas_created ON eib_message_schemas (created_at)`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS eib_routing_rules (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id varchar(255) NOT NULL,
        name varchar(200) NOT NULL,
        source_topic varchar(200) NOT NULL,
        condition text NOT NULL,
        target_topics text NOT NULL,
        action varchar(20) NOT NULL DEFAULT 'forward',
        transformation_id varchar(200),
        priority integer NOT NULL DEFAULT 0,
        is_enabled boolean NOT NULL DEFAULT true,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_routing_org_source_enabled ON eib_routing_rules (organization_id, source_topic, is_enabled)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_routing_org_priority ON eib_routing_rules (organization_id, priority)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_routing_created ON eib_routing_rules (created_at)`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS eib_transformations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id varchar(255) NOT NULL,
        name varchar(200) NOT NULL,
        source_topic varchar(200) NOT NULL,
        target_topic varchar(200) NOT NULL,
        mapping text NOT NULL,
        is_enabled boolean NOT NULL DEFAULT true,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_transform_org_topics ON eib_transformations (organization_id, source_topic, target_topic, is_enabled)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_transform_created ON eib_transformations (created_at)`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS eib_dead_letters (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id varchar(255) NOT NULL,
        original_message_id varchar(100),
        topic varchar(200) NOT NULL,
        subject varchar(200),
        payload text NOT NULL,
        headers text,
        error text NOT NULL,
        retry_count integer NOT NULL DEFAULT 0,
        status varchar(20) NOT NULL DEFAULT 'open',
        resolution varchar(20),
        failed_at timestamp,
        resolved_at timestamp,
        resolved_by varchar(100),
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_dlq_org_status ON eib_dead_letters (organization_id, status)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_dlq_org_failed ON eib_dead_letters (organization_id, failed_at)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_dlq_message ON eib_dead_letters (original_message_id)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_dlq_created ON eib_dead_letters (created_at)`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS eib_message_replays (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id varchar(255) NOT NULL,
        name varchar(200) NOT NULL,
        source_topic varchar(200) NOT NULL,
        filter text,
        status varchar(20) NOT NULL DEFAULT 'queued',
        total integer NOT NULL DEFAULT 0,
        processed integer NOT NULL DEFAULT 0,
        succeeded integer NOT NULL DEFAULT 0,
        failed integer NOT NULL DEFAULT 0,
        error text,
        started_at timestamp,
        completed_at timestamp,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_replays_org_status ON eib_message_replays (organization_id, status)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_replays_created ON eib_message_replays (created_at)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_eib_replays_completed ON eib_message_replays (completed_at)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(`DROP TABLE IF EXISTS eib_message_replays`);
    await queryRunner.query(`DROP TABLE IF EXISTS eib_dead_letters`);
    await queryRunner.query(`DROP TABLE IF EXISTS eib_transformations`);
    await queryRunner.query(`DROP TABLE IF EXISTS eib_routing_rules`);
    await queryRunner.query(`DROP TABLE IF EXISTS eib_message_schemas`);
    await queryRunner.query(`DROP TABLE IF EXISTS eib_integration_messages`);
  }
}
