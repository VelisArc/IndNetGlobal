import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export const IOT_DEVICE_STATUSES = ['provisioned', 'online', 'offline', 'maintenance', 'retired'] as const;
export type IotDeviceStatus = (typeof IOT_DEVICE_STATUSES)[number];

export const IOT_DEVICE_TYPES = ['sensor', 'gateway', 'meter', 'controller', 'camera', 'tracker', 'actuator'] as const;
export type IotDeviceType = (typeof IOT_DEVICE_TYPES)[number];

export const IOT_ALERT_SEVERITIES = ['info', 'warning', 'critical'] as const;
export type IotAlertSeverity = (typeof IOT_ALERT_SEVERITIES)[number];

export const IOT_ALERT_STATUSES = ['open', 'acknowledged', 'resolved', 'suppressed'] as const;
export type IotAlertStatus = (typeof IOT_ALERT_STATUSES)[number];

export const IOT_COMMAND_STATUSES = ['pending', 'sent', 'delivered', 'failed', 'cancelled'] as const;
export type IotCommandStatus = (typeof IOT_COMMAND_STATUSES)[number];

/** An edge device registered to a tenant and, optionally, a physical asset. */
@Entity('iotx_devices')
@Check(
  'CHK_iotx_device_status',
  `status IN (${IOT_DEVICE_STATUSES.map((v) => `'${v}'`).join(',')})`,
)
@Check(
  'CHK_iotx_device_type',
  `device_type IN (${IOT_DEVICE_TYPES.map((v) => `'${v}'`).join(',')})`,
)
@Index('IDX_iotx_device_org_status', ['organization_id', 'status'])
@Index('IDX_iotx_device_org_type', ['organization_id', 'device_type'])
@Unique('UQ_iotx_device_serial', ['organization_id', 'serial_number'])
export class IotDevice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'varchar', length: 120 })
  serial_number: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 30 })
  device_type: IotDeviceType;

  @Column({ type: 'varchar', length: 30, default: 'provisioned' })
  status: IotDeviceStatus;

  @Column({ type: 'varchar', length: 100, default: '' })
  location: string;

  @Column({ type: 'varchar', length: 20, default: '' })
  metric_name: string;

  @Column({ type: 'varchar', length: 20, default: '' })
  unit: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  linked_asset_id: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  firmware_version: string | null;

  @Column({ type: Date, nullable: true })
  last_seen_at: Date | null;

  @Column({ type: 'int', default: 0 })
  reading_count: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, unknown> | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/** One ingested sensor reading. Batched writes use a stable request key. */
@Entity('iotx_telemetry')
@Index('IDX_iotx_telemetry_device_time', ['organization_id', 'device_id', 'recorded_at'])
@Index('IDX_iotx_telemetry_org_metric', ['organization_id', 'metric_name'])
@Unique('UQ_iotx_telemetry_dedupe', ['organization_id', 'device_id', 'request_key'])
export class IotTelemetry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'uuid' })
  device_id: string;

  @Column({ type: 'varchar', length: 20 })
  metric_name: string;

  @Column({ type: 'varchar', length: 20, default: '' })
  unit: string;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  value: number;

  @Column({ type: 'boolean', default: false })
  is_anomaly: boolean;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  anomaly_score: number;

  @Column({ type: Date })
  recorded_at: Date;

  /** Caller supplied idempotency key; duplicates are ignored. */
  @Column({ type: 'varchar', length: 120 })
  request_key: string;

  @Column({ type: 'simple-json', nullable: true })
  payload: Record<string, unknown> | null;

  @CreateDateColumn()
  created_at: Date;
}

/** A threshold or statistical rule evaluated on every ingested reading. */
@Entity('iotx_alert_rules')
@Check(
  'CHK_iotx_alert_rule_severity',
  `severity IN (${IOT_ALERT_SEVERITIES.map((v) => `'${v}'`).join(',')})`,
)
@Index('IDX_iotx_alert_rule_org_device', ['organization_id', 'device_id'])
export class IotAlertRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  /** Null means the rule applies to every device in the tenant. */
  @Column({ type: 'uuid', nullable: true })
  device_id: string | null;

  @Column({ type: 'varchar', length: 20, default: '' })
  metric_name: string;

  @Column({ type: 'varchar', length: 20, default: 'gt' })
  operator: string;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  threshold: number;

  @Column({ type: 'decimal', precision: 20, scale: 6, nullable: true })
  upper_threshold: number | null;

  @Column({ type: 'varchar', length: 20, default: 'warning' })
  severity: IotAlertSeverity;

  @Column({ type: 'int', default: 15 })
  cooldown_minutes: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/** An alert raised by a rule or by statistical anomaly detection. */
@Entity('iotx_alerts')
@Check(
  'CHK_iotx_alert_status',
  `status IN (${IOT_ALERT_STATUSES.map((v) => `'${v}'`).join(',')})`,
)
@Check(
  'CHK_iotx_alert_severity',
  `severity IN (${IOT_ALERT_SEVERITIES.map((v) => `'${v}'`).join(',')})`,
)
@Index('IDX_iotx_alert_org_status', ['organization_id', 'status'])
@Index('IDX_iotx_alert_device', ['organization_id', 'device_id'])
export class IotAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'uuid' })
  device_id: string;

  @Column({ type: 'uuid', nullable: true })
  rule_id: string | null;

  @Column({ type: 'varchar', length: 20, default: '' })
  metric_name: string;

  @Column({ type: 'varchar', length: 20, default: 'warning' })
  severity: IotAlertSeverity;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: IotAlertStatus;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  observed_value: number;

  @Column({ type: 'varchar', length: 300, default: '' })
  message: string;

  @Column({ type: 'simple-json', nullable: true })
  evidence: Record<string, unknown> | null;

  @Column({ type: Date, nullable: true })
  acknowledged_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by: string | null;

  @Column({ type: Date, nullable: true })
  resolved_at: Date | null;

  @CreateDateColumn()
  created_at: Date;
}

/** Outbound command queued for an edge device with an explicit lifecycle. */
@Entity('iotx_commands')
@Check(
  'CHK_iotx_command_status',
  `status IN (${IOT_COMMAND_STATUSES.map((v) => `'${v}'`).join(',')})`,
)
@Index('IDX_iotx_command_device', ['organization_id', 'device_id'])
export class IotCommand {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'uuid' })
  device_id: string;

  @Column({ type: 'varchar', length: 80 })
  command: string;

  @Column({ type: 'simple-json', nullable: true })
  arguments: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: IotCommandStatus;

  @Column({ type: 'varchar', length: 300, default: '' })
  result_message: string;

  @Column({ type: 'uuid', nullable: true })
  issued_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
