import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * IoT Sensor Monitoring & Alerting: devices, sensor readings, alert rules, alerts.
 */
export class IotMonitoring20261204093000 implements MigrationInterface {
  name = 'IotMonitoring20261204093000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS iot_devices (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      device_id varchar(60) NOT NULL,
      device_name varchar(120) NOT NULL,
      type varchar(40) NOT NULL DEFAULT 'temperature_sensor',
      status varchar(24) NOT NULL DEFAULT 'offline',
      warehouse_id varchar(40) NOT NULL DEFAULT '',
      location varchar(200) NOT NULL DEFAULT '',
      manufacturer varchar(100) NOT NULL DEFAULT '',
      model varchar(100) NOT NULL DEFAULT '',
      firmware_version varchar(100) NOT NULL DEFAULT '',
      ip_address text NOT NULL DEFAULT '',
      mac_address text NOT NULL DEFAULT '',
      capabilities text NOT NULL DEFAULT '{}',
      config text NOT NULL DEFAULT '{}',
      last_seen_at timestamp,
      last_error text NOT NULL DEFAULT '',
      error_count integer NOT NULL DEFAULT 0,
      installed_at timestamp,
      decommissioned_at timestamp,
      installed_by text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_iot_device_type" CHECK (type IN ('temperature_sensor','humidity_sensor','pressure_sensor','weight_sensor','vibration_sensor','energy_meter','gps_tracker','rfid_reader','camera','plc_controller')),
      CONSTRAINT "CHK_iot_device_status" CHECK (status IN ('online','offline','maintenance','error','decommissioned'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_iot_device_device_id" ON iot_devices (organization_id, device_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_iot_device_org_status" ON iot_devices (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_iot_device_org_type" ON iot_devices (organization_id, type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_iot_device_warehouse" ON iot_devices (organization_id, warehouse_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS iot_sensor_readings (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      device_id varchar NOT NULL,
      type varchar(40) NOT NULL DEFAULT 'temperature',
      value numeric(15,4) NOT NULL DEFAULT 0,
      unit varchar(20) NOT NULL DEFAULT '',
      metadata text NOT NULL DEFAULT '{}',
      reading_time timestamptz NOT NULL,
      quality text NOT NULL DEFAULT 'good',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_iot_reading_type" CHECK (type IN ('temperature','humidity','pressure','weight','vibration','energy','location','rfid','custom'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_iot_reading_device_time" ON iot_sensor_readings (device_id, reading_time DESC, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_iot_reading_org_time" ON iot_sensor_readings (organization_id, reading_time DESC, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_iot_reading_type" ON iot_sensor_readings (organization_id, type, reading_time DESC)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS iot_alert_rules (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      rule_name varchar(120) NOT NULL,
      description text NOT NULL DEFAULT '',
      device_id varchar NOT NULL,
      type varchar(40) NOT NULL DEFAULT 'threshold_above',
      condition text NOT NULL DEFAULT '{}',
      severity varchar(20) NOT NULL DEFAULT 'medium',
      is_enabled boolean NOT NULL DEFAULT true,
      trigger_count integer NOT NULL DEFAULT 0,
      last_triggered_at timestamp,
      created_by text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_iot_alert_rule_type" CHECK (type IN ('threshold_above','threshold_below','threshold_range','device_offline','value_change','anomaly')),
      CONSTRAINT "CHK_iot_alert_rule_severity" CHECK (severity IN ('low','medium','high','critical'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_iot_alert_rule_org_device" ON iot_alert_rules (organization_id, device_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_iot_alert_rule_org_enabled" ON iot_alert_rules (organization_id, is_enabled)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS iot_alerts (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      device_id varchar NOT NULL,
      alert_rule_id uuid,
      title varchar(200) NOT NULL,
      description text NOT NULL DEFAULT '',
      severity varchar(20) NOT NULL DEFAULT 'medium',
      status varchar(24) NOT NULL DEFAULT 'open',
      trigger_data text NOT NULL DEFAULT '{}',
      acknowledged_by text NOT NULL DEFAULT '',
      acknowledged_at timestamp,
      resolution_note text NOT NULL DEFAULT '',
      resolved_at timestamp,
      resolved_by uuid,
      escalation_level integer NOT NULL DEFAULT 0,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_iot_alert_status" CHECK (status IN ('open','acknowledged','resolved','suppressed')),
      CONSTRAINT "CHK_iot_alert_severity" CHECK (severity IN ('low','medium','high','critical'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_iot_alert_org_status" ON iot_alerts (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_iot_alert_device" ON iot_alerts (device_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_iot_alert_rule" ON iot_alerts (alert_rule_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_iot_alert_severity" ON iot_alerts (organization_id, severity, created_at DESC)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS iot_alerts');
    await runner.query('DROP TABLE IF EXISTS iot_alert_rules');
    await runner.query('DROP TABLE IF EXISTS iot_sensor_readings');
    await runner.query('DROP TABLE IF EXISTS iot_devices');
  }
}
