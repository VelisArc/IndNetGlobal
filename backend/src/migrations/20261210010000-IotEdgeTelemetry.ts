import { MigrationInterface, QueryRunner } from 'typeorm';

/** IoT device registry, telemetry ledger, rules, alerts and commands. Additive only. */
export class IotEdgeTelemetry20261210010000 implements MigrationInterface {
  name = 'IotEdgeTelemetry20261210010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS iotx_devices (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        serial_number VARCHAR(120) NOT NULL,
        name VARCHAR(200) NOT NULL,
        device_type VARCHAR(30) NOT NULL
          CHECK (device_type IN ('sensor','gateway','meter','controller','camera','tracker','actuator')),
        status VARCHAR(30) NOT NULL DEFAULT 'provisioned'
          CHECK (status IN ('provisioned','online','offline','maintenance','retired')),
        location VARCHAR(100) NOT NULL DEFAULT '',
        metric_name VARCHAR(20) NOT NULL DEFAULT '',
        unit VARCHAR(20) NOT NULL DEFAULT '',
        linked_asset_id VARCHAR(100),
        firmware_version VARCHAR(100),
        last_seen_at TIMESTAMPTZ,
        reading_count INTEGER NOT NULL DEFAULT 0,
        metadata JSONB,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_iotx_device_serial ON iotx_devices(organization_id, serial_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_iotx_device_org_status ON iotx_devices(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_iotx_device_org_type ON iotx_devices(organization_id, device_type)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS iotx_telemetry (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        device_id UUID NOT NULL,
        metric_name VARCHAR(20) NOT NULL,
        unit VARCHAR(20) NOT NULL DEFAULT '',
        value NUMERIC(20,6) NOT NULL,
        is_anomaly BOOLEAN NOT NULL DEFAULT FALSE,
        anomaly_score NUMERIC(10,3) NOT NULL DEFAULT 0,
        recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        request_key VARCHAR(120) NOT NULL,
        payload JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_iotx_telemetry_dedupe ON iotx_telemetry(organization_id, device_id, request_key)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_iotx_telemetry_device_time ON iotx_telemetry(organization_id, device_id, recorded_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_iotx_telemetry_org_metric ON iotx_telemetry(organization_id, metric_name)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS iotx_alert_rules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        device_id UUID,
        metric_name VARCHAR(20) NOT NULL DEFAULT '',
        operator VARCHAR(20) NOT NULL DEFAULT 'gt',
        threshold NUMERIC(20,6) NOT NULL,
        upper_threshold NUMERIC(20,6),
        severity VARCHAR(20) NOT NULL DEFAULT 'warning'
          CHECK (severity IN ('info','warning','critical')),
        cooldown_minutes INTEGER NOT NULL DEFAULT 15,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_iotx_alert_rule_org_device ON iotx_alert_rules(organization_id, device_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS iotx_alerts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        device_id UUID NOT NULL,
        rule_id UUID,
        metric_name VARCHAR(20) NOT NULL DEFAULT '',
        severity VARCHAR(20) NOT NULL DEFAULT 'warning'
          CHECK (severity IN ('info','warning','critical')),
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','acknowledged','resolved','suppressed')),
        observed_value NUMERIC(20,6) NOT NULL,
        message VARCHAR(300) NOT NULL DEFAULT '',
        evidence JSONB,
        acknowledged_at TIMESTAMPTZ,
        acknowledged_by UUID,
        resolved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_iotx_alert_org_status ON iotx_alerts(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_iotx_alert_device ON iotx_alerts(organization_id, device_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS iotx_commands (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        device_id UUID NOT NULL,
        command VARCHAR(80) NOT NULL,
        arguments JSONB,
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','sent','delivered','failed','cancelled')),
        result_message VARCHAR(300) NOT NULL DEFAULT '',
        issued_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_iotx_command_device ON iotx_commands(organization_id, device_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS iotx_commands`);
    await runner.query(`DROP TABLE IF EXISTS iotx_alerts`);
    await runner.query(`DROP TABLE IF EXISTS iotx_alert_rules`);
    await runner.query(`DROP TABLE IF EXISTS iotx_telemetry`);
    await runner.query(`DROP TABLE IF EXISTS iotx_devices`);
  }
}
