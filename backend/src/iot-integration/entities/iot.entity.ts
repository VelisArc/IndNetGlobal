import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DeviceStatus {
  ONLINE = 'online',
  OFFLINE = 'offline',
  MAINTENANCE = 'maintenance',
  ERROR = 'error',
  PROVISIONING = 'provisioning',
  DECOMMISSIONED = 'decommissioned',
}

export enum DeviceType {
  SENSOR = 'sensor',
  ACTUATOR = 'actuator',
  GATEWAY = 'gateway',
  CONTROLLER = 'controller',
  TRACKER = 'tracker',
  METER = 'meter',
  CAMERA = 'camera',
  RFID_READER = 'rfid_reader',
  BARCODE_SCANNER = 'barcode_scanner',
  WEIGHT_SCALE = 'weight_scale',
  TEMPERATURE_SENSOR = 'temperature_sensor',
  HUMIDITY_SENSOR = 'humidity_sensor',
  PRESSURE_SENSOR = 'pressure_sensor',
  VIBRATION_SENSOR = 'vibration_sensor',
  PROXIMITY_SENSOR = 'proximity_sensor',
  FLOW_METER = 'flow_meter',
  LEVEL_SENSOR = 'level_sensor',
  CUSTOM = 'custom',
}

export enum Protocol {
  MQTT = 'mqtt',
  COAP = 'coap',
  HTTP = 'http',
  HTTPS = 'https',
  WEBSOCKET = 'websocket',
  MODBUS = 'modbus',
  OPC_UA = 'opc_ua',
  BACNET = 'bacnet',
  LORAWAN = 'lorawan',
  SIGFOX = 'sigfox',
  NB_IOT = 'nb_iot',
  ZIGBEE = 'zigbee',
  ZWAVE = 'zwave',
  BLUETOOTH = 'bluetooth',
  THREAD = 'thread',
  CUSTOM = 'custom',
}

export enum DataType {
  TELEMETRY = 'telemetry',
  EVENT = 'event',
  STATE = 'state',
  COMMAND = 'command',
  CONFIG = 'config',
  FIRMWARE = 'firmware',
  LOG = 'log',
  ALERT = 'alert',
}

export enum TelemetryAggregation {
  NONE = 'none',
  MIN = 'min',
  MAX = 'max',
  AVG = 'avg',
  SUM = 'sum',
  COUNT = 'count',
  FIRST = 'first',
  LAST = 'last',
  PERCENTILE_50 = 'p50',
  PERCENTILE_95 = 'p95',
  PERCENTILE_99 = 'p99',
}

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

export enum FirmwareStatus {
  PENDING = 'pending',
  DOWNLOADING = 'downloading',
  VERIFYING = 'verifying',
  INSTALLING = 'installing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ROLLED_BACK = 'rolled_back',
}

@Entity('iot_devices')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'device_type'])
@Index(['organization_id', 'gateway_id'])
@Index(['serial_number', 'organization_id'], { unique: true })
@Index(['mac_address', 'organization_id'], { unique: true })
export class IoTDevice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  serial_number: string;

  @Column({ type: 'varchar', length: 17, nullable: true })
  @Index()
  mac_address: string;

  @Column({ type: 'enum', enum: DeviceType })
  device_type: DeviceType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  model: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  manufacturer: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  firmware_version: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  hardware_version: string;

  @Column({ type: 'enum', enum: Protocol })
  protocol: Protocol;

  @Column({ type: 'jsonb', nullable: true })
  connection_config: {
    host?: string;
    port?: number;
    topic_prefix?: string;
    client_id?: string;
    username?: string;
    password?: string;
    ca_cert?: string;
    client_cert?: string;
    client_key?: string;
    keepalive?: number;
    qos?: 0 | 1 | 2;
    clean_session?: boolean;
    custom?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  device_config: {
    sampling_rate_ms?: number;
    report_interval_ms?: number;
    thresholds?: Record<string, { min?: number; max?: number; unit: string }>;
    calibration?: Record<string, number>;
    tags?: Record<string, string>;
    location?: { lat: number; lon: number; alt?: number };
    metadata?: Record<string, any>;
  };

  @Column({ type: 'enum', enum: DeviceStatus, default: DeviceStatus.PROVISIONING })
  status: DeviceStatus;

  @Column({ type: 'text', nullable: true })
  status_message: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  gateway_id: string;

  @ManyToOne(() => IoTDevice, { nullable: true })
  @JoinColumn({ name: 'gateway_id' })
  gateway: IoTDevice;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_device_id: string;

  @ManyToOne(() => IoTDevice, { nullable: true })
  @JoinColumn({ name: 'parent_device_id' })
  parentDevice: IoTDevice;

  @Column({ type: 'timestamp', nullable: true })
  last_seen_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  last_telemetry_at: Date;

  @Column({ type: 'bigint', default: 0 })
  telemetry_count: number;

  @Column({ type: 'bigint', default: 0 })
  event_count: number;

  @Column({ type: 'bigint', default: 0 })
  alert_count: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  battery_level: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  signal_strength: number;

  @Column({ type: 'jsonb', nullable: true })
  health_metrics: {
    cpu_usage?: number;
    memory_usage?: number;
    disk_usage?: number;
    uptime_seconds?: number;
    error_rate?: number;
  };

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  site_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  asset_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => DeviceTelemetry, (t) => t.device)
  telemetry: DeviceTelemetry[];

  @OneToMany(() => DeviceEvent, (e) => e.device)
  events: DeviceEvent[];

  @OneToMany(() => DeviceAlert, (a) => a.device)
  alerts: DeviceAlert[];

  @OneToMany(() => FirmwareUpdate, (f) => f.device)
  firmwareUpdates: FirmwareUpdate[];

  @OneToMany(() => DeviceCommand, (c) => c.device)
  commands: DeviceCommand[];

  get is_online(): boolean {
    if (!this.last_seen_at) return false;
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    return this.last_seen_at > fiveMinutesAgo && this.status === DeviceStatus.ONLINE;
  }
}

@Entity('iot_device_telemetry')
@Index(['device_id', 'timestamp'])
@Index(['organization_id', 'timestamp'])
@Index(['device_id', 'metric_name', 'timestamp'])
export class DeviceTelemetry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  device_id: string;

  @ManyToOne(() => IoTDevice, (d) => d.telemetry, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device: IoTDevice;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  metric_name: string;

  @Column({ type: 'varchar', length: 50 })
  data_type: string; // numeric, string, boolean, json

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  numeric_value: number;

  @Column({ type: 'text', nullable: true })
  string_value: string;

  @Column({ type: 'boolean', nullable: true })
  boolean_value: boolean;

  @Column({ type: 'jsonb', nullable: true })
  json_value: Record<string, any>;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unit: string;

  @Column({ type: 'timestamp' })
  @Index()
  timestamp: Date;

  @Column({ type: 'jsonb', nullable: true })
  tags: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('iot_device_events')
@Index(['device_id', 'timestamp'])
@Index(['organization_id', 'event_type', 'timestamp'])
export class DeviceEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  device_id: string;

  @ManyToOne(() => IoTDevice, (d) => d.events, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device: IoTDevice;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  event_type: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  payload: Record<string, any>;

  @Column({ type: 'enum', enum: ['info', 'warning', 'error', 'critical'], default: 'info' })
  severity: string;

  @Column({ type: 'timestamp' })
  @Index()
  timestamp: Date;

  @Column({ type: 'boolean', default: false })
  acknowledged: boolean;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'acknowledged_by_id' })
  acknowledgedBy: User;

  @Column({ type: 'timestamp', nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('iot_device_alerts')
@Index(['device_id', 'status'])
@Index(['organization_id', 'severity', 'status'])
@Index(['organization_id', 'created_at'])
export class DeviceAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  device_id: string;

  @ManyToOne(() => IoTDevice, (d) => d.alerts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device: IoTDevice;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  alert_type: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'enum', enum: AlertSeverity })
  severity: AlertSeverity;

  @Column({ type: 'jsonb', nullable: true })
  trigger_condition: {
    metric: string;
    operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'change';
    threshold: number;
    duration_seconds?: number;
    aggregation?: TelemetryAggregation;
  };

  @Column({ type: 'jsonb', nullable: true })
  trigger_value: Record<string, any>;

  @Column({ type: 'enum', enum: ['active', 'acknowledged', 'resolved', 'suppressed'], default: 'active' })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'acknowledged_by_id' })
  acknowledgedBy: User;

  @Column({ type: 'timestamp', nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'uuid', nullable: true })
  resolved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'resolved_by_id' })
  resolvedBy: User;

  @Column({ type: 'timestamp', nullable: true })
  resolved_at: Date;

  @Column({ type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ type: 'timestamp' })
  @Index()
  triggered_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('iot_device_commands')
@Index(['device_id', 'status'])
@Index(['organization_id', 'created_at'])
export class DeviceCommand {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  device_id: string;

  @ManyToOne(() => IoTDevice, (d) => d.commands, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device: IoTDevice;

  @Column({ type: 'varchar', length: 100 })
  command: string;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'enum', enum: ['pending', 'sent', 'acknowledged', 'completed', 'failed', 'timeout', 'cancelled'], default: 'pending' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  response: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  correlation_id: string;

  @Column({ type: 'timestamp', nullable: true })
  sent_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  issued_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'issued_by_id' })
  issuedBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('iot_firmware')
@Index(['organization_id', 'device_type', 'version'])
@Index(['organization_id', 'status'])
export class Firmware {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  version: string;

  @Column({ type: 'enum', enum: DeviceType })
  device_type: DeviceType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  manufacturer: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  model: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  release_notes: string;

  @Column({ type: 'varchar', length: 500 })
  file_url: string;

  @Column({ type: 'varchar', length: 64 })
  file_hash: string;

  @Column({ type: 'bigint' })
  file_size_bytes: number;

  @Column({ type: 'enum', enum: ['draft', 'testing', 'staging', 'production', 'deprecated', 'archived'], default: 'draft' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  compatibility: {
    min_hardware_version?: string;
    max_hardware_version?: string;
    supported_models?: string[];
    required_firmware_version?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => FirmwareUpdate, (f) => f.firmware)
  updates: FirmwareUpdate[];
}

@Entity('iot_firmware_updates')
@Index(['device_id', 'status'])
@Index(['firmware_id', 'status'])
@Index(['organization_id', 'status'])
export class FirmwareUpdate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  device_id: string;

  @ManyToOne(() => IoTDevice, (d) => d.firmwareUpdates, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device: IoTDevice;

  @Column({ type: 'uuid' })
  @Index()
  firmware_id: string;

  @ManyToOne(() => Firmware, (f) => f.updates, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'firmware_id' })
  firmware: Firmware;

  @Column({ type: 'enum', enum: FirmwareStatus, default: FirmwareStatus.PENDING })
  status: FirmwareStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  progress_percentage: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  initiated_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'initiated_by_id' })
  initiatedBy: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('iot_gateways')
@Index(['organization_id', 'status'])
@Index(['serial_number', 'organization_id'], { unique: true })
export class IoTGateway {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  serial_number: string;

  @Column({ type: 'varchar', length: 17, nullable: true })
  mac_address: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  model: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  manufacturer: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  firmware_version: string;

  @Column({ type: 'enum', enum: ['online', 'offline', 'maintenance', 'error'], default: 'offline' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  network_config: {
    ip_address?: string;
    subnet_mask?: string;
    gateway?: string;
    dns?: string[];
    wifi_ssid?: string;
    wifi_password?: string;
    cellular_apn?: string;
    ethernet_config?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  protocols: {
    mqtt?: { enabled: boolean; port: number; ssl: boolean };
    coap?: { enabled: boolean; port: number };
    http?: { enabled: boolean; port: number; ssl: boolean };
    modbus?: { enabled: boolean; port: number };
    opc_ua?: { enabled: boolean; port: number; security_policy: string };
    lorawan?: { enabled: boolean; frequency_plan: string };
    custom?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  edge_computing: {
    enabled: boolean;
    runtime?: 'docker' | 'k3s' | 'custom';
    resources?: { cpu_cores: number; memory_mb: number; storage_gb: number };
    deployed_apps?: { name: string; version: string; status: string }[];
  };

  @Column({ type: 'timestamp', nullable: true })
  last_heartbeat_at: Date;

  @Column({ type: 'int', default: 0 })
  connected_devices: number;

  @Column({ type: 'bigint', default: 0 })
  messages_processed: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  cpu_usage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  memory_usage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  disk_usage: number;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  site_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => IoTDevice, (d) => d.gateway)
  devices: IoTDevice[];
}

@Entity('iot_device_groups')
@Index(['organization_id', 'name'], { unique: true })
export class DeviceGroup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  filters: {
    device_types?: DeviceType[];
    statuses?: DeviceStatus[];
    site_ids?: string[];
    asset_ids?: string[];
    tags?: Record<string, string>;
    custom_query?: string;
  };

  @Column({ type: 'boolean', default: false })
  is_dynamic: boolean;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => DeviceGroupMember, (m) => m.group)
  members: DeviceGroupMember[];
}

@Entity('iot_device_group_members')
@Index(['group_id', 'device_id'], { unique: true })
export class DeviceGroupMember {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  group_id: string;

  @ManyToOne(() => DeviceGroup, (g) => g.members, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'group_id' })
  group: DeviceGroup;

  @Column({ type: 'uuid' })
  @Index()
  device_id: string;

  @ManyToOne(() => IoTDevice, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device: IoTDevice;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('iot_telemetry_aggregates')
@Index(['device_id', 'metric_name', 'window_start'])
@Index(['organization_id', 'window_start'])
export class TelemetryAggregate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  device_id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  metric_name: string;

  @Column({ type: 'enum', enum: TelemetryAggregation })
  aggregation: TelemetryAggregation;

  @Column({ type: 'timestamp' })
  @Index()
  window_start: Date;

  @Column({ type: 'timestamp' })
  window_end: Date;

  @Column({ type: 'decimal', precision: 18, scale: 6 })
  value: number;

  @Column({ type: 'bigint', default: 0 })
  sample_count: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  min_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  max_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  std_dev: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unit: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('iot_digital_twins')
@Index(['organization_id', 'device_id'], { unique: true })
@Index(['organization_id', 'asset_id'])
export class DigitalTwin {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  device_id: string;

  @ManyToOne(() => IoTDevice, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device: IoTDevice;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  asset_id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  model: {
    type: string;
    properties: Record<string, { type: string; unit?: string; description?: string }>;
    relationships: { target_id: string; relationship_type: string }[];
    geometry?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  state: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  last_synced_at: Date;

  @Column({ type: 'enum', enum: ['synced', 'out_of_sync', 'error'], default: 'out_of_sync' })
  sync_status: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}