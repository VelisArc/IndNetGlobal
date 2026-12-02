import { MigrationInterface, QueryRunner } from 'typeorm';

export class IotEdgePlatform20261209000000 implements MigrationInterface {
  name = 'IotEdgePlatform20261209000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`
      CREATE TABLE IF NOT EXISTS iot_devices (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        device_uid varchar(100) NOT NULL,
        name varchar(200) NOT NULL,
        description text DEFAULT '',
        type varchar(40) DEFAULT 'other',
        status varchar(24) DEFAULT 'provisioning',
        connectivity varchar(30) DEFAULT 'wifi',
        location jsonb DEFAULT '{}'::jsonb,
        capabilities jsonb DEFAULT '{}'::jsonb,
        firmware_version varchar(100),
        hardware_version varchar(100),
        metadata jsonb DEFAULT '{}'::jsonb,
        last_heartbeat jsonb DEFAULT '{}'::jsonb,
        heartbeat_count int DEFAULT 0,
        last_seen_at timestamp without time zone,
        registered_at timestamp without time zone,
        decommissioned_at timestamp without time zone,
        version int DEFAULT 1,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);

    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_iot_devices_device_uid
        ON iot_devices (organization_id, device_uid);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_iot_devices_org_status
        ON iot_devices (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_iot_devices_org_type
        ON iot_devices (organization_id, type, status);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS iot_telemetry (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        device_id uuid NOT NULL,
        type varchar(40) NOT NULL,
        payload jsonb DEFAULT '{}'::jsonb,
        tags jsonb DEFAULT '{}'::jsonb,
        level varchar(24) DEFAULT 'info',
        alerts jsonb DEFAULT '[]'::jsonb,
        gateway_ids varchar[] DEFAULT '{}',
        recorded_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);

    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_iot_telemetry_device_time
        ON iot_telemetry (organization_id, device_id, recorded_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_iot_telemetry_org_time
        ON iot_telemetry (organization_id, type, recorded_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_iot_telemetry_alert_level
        ON iot_telemetry (organization_id, level, recorded_at);
    `);

    await runner.query(`
      ALTER TABLE iot_telemetry
        ADD CONSTRAINT FK_iot_telemetry_device
        FOREIGN KEY (device_id) REFERENCES iot_devices(id) ON DELETE CASCADE;
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS iot_edge_rules (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(200) NOT NULL,
        description text DEFAULT '',
        device_id uuid,
        telemetry_type varchar(40),
        conditions jsonb DEFAULT '[]'::jsonb,
        actions jsonb DEFAULT '[]'::jsonb,
        schedule jsonb DEFAULT '{}'::jsonb,
        status varchar(24) DEFAULT 'draft',
        trigger_count int DEFAULT 0,
        last_triggered_at timestamp without time zone,
        version int DEFAULT 1,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);

    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_iot_edge_rules_org_status
        ON iot_edge_rules (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_iot_edge_rules_org_device
        ON iot_edge_rules (organization_id, device_id);
    `);

    await runner.query(`
      ALTER TABLE iot_edge_rules
        ADD CONSTRAINT FK_iot_edge_rules_device
        FOREIGN KEY (device_id) REFERENCES iot_devices(id) ON DELETE SET NULL;
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`ALTER TABLE iot_edge_rules DROP CONSTRAINT IF EXISTS FK_iot_edge_rules_device`);
    await runner.query(`ALTER TABLE iot_telemetry DROP CONSTRAINT IF EXISTS FK_iot_telemetry_device`);
    await runner.query(`DROP TABLE IF EXISTS iot_edge_rules`);
    await runner.query(`DROP TABLE IF EXISTS iot_telemetry`);
    await runner.query(`DROP TABLE IF EXISTS iot_devices`);
  }
}
