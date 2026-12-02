import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Warehouse } from '../../warehouse-management/entities/warehouse-management.entity';

export enum DeviceType {
  SENSOR = 'sensor',
  ACTUATOR = 'actuator',
  GATEWAY = 'gateway',
  CONTROLLER = 'controller',
  RFID_READER = 'rfid_reader',
  BARCODE_SCANNER = 'barcode_scanner',
  WEIGHT_SCALE = 'weight_scale',
  DIMENSIONER = 'dimensioner',
  CAMERA = 'camera',
  GPS_TRACKER = 'gps_tracker',
  TEMPERATURE_MONITOR = 'temperature_monitor',
  HUMIDITY_MONITOR = 'humidity_monitor',
  VIBRATION_SENSOR = 'vibration_sensor',
  PRESSURE_SENSOR = 'pressure_sensor',
  FLOW_METER = 'flow_meter',
  LEVEL_SENSOR = 'level_sensor',
  PROXIMITY_SENSOR = 'proximity_sensor',
  SMART_LABEL = 'smart_label',
  WEARABLE = 'wearable',
  ROBOT = 'robot',
  DRONE = 'drone',
  AGV = 'agv',
  CUSTOM = 'custom',
}

export enum DeviceStatus {
  PROVISIONING = 'provisioning',
  ONLINE = 'online',
  OFFLINE = 'offline',
  MAINTENANCE = 'maintenance',
  ERROR = 'error',
  DECOMMISSIONED = 'decommissioned',
  LOST = 'lost',
}

export enum ConnectivityType {
  WIFI = 'wifi',
  ETHERNET = 'ethernet',
  CELLULAR_4G = 'cellular_4g',
  CELLULAR_5G = 'cellular_5g',
  LORAWAN = 'lorawan',
  SIGFOX = 'sigfox',
  NB_IOT = 'nb_iot',
  ZIGBEE = 'zigbee',
  BLUETOOTH = 'bluetooth',
  THREAD = 'thread',
  MATTER = 'matter',
  SATELLITE = 'satellite',
  CUSTOM = 'custom',
}

export enum TelemetryDataType {
  TEMPERATURE = 'temperature',
  HUMIDITY = 'humidity',
  PRESSURE = 'pressure',
  VIBRATION = 'vibration',
  ACCELERATION = 'acceleration',
  LOCATION = 'location',
  WEIGHT = 'weight',
  DIMENSIONS = 'dimensions',
  LEVEL = 'level',
  FLOW_RATE = 'flow_rate',
  VOLTAGE = 'voltage',
  CURRENT = 'current',
  POWER = 'power',
  ENERGY = 'energy',
  SIGNAL_STRENGTH = 'signal_strength',
  BATTERY_LEVEL = 'battery_level',
  CPU_USAGE = 'cpu_usage',
  MEMORY_USAGE = 'memory_usage',
  DISK_USAGE = 'disk_usage',
  NETWORK_TRAFFIC = 'network_traffic',
  CUSTOM = 'custom',
}

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

export enum AlertStatus {
  ACTIVE = 'active',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
}

export enum TwinType {
  PRODUCT = 'product',
  ASSET = 'asset',
  PROCESS = 'process',
  FACILITY = 'facility',
  SYSTEM = 'system',
  SUPPLY_CHAIN = 'supply_chain',
  CUSTOM = 'custom',
}

export enum TwinStatus {
  DESIGN = 'design',
  COMMISSIONING = 'commissioning',
  OPERATIONAL = 'operational',
  MAINTENANCE = 'maintenance',
  DECOMMISSIONED = 'decommissioned',
}

export enum SimulationType {
  WHAT_IF = 'what_if',
  PREDICTIVE = 'predictive',
  OPTIMIZATION = 'optimization',
  TRAINING = 'training',
  STRESS_TEST = 'stress_test',
}

export enum CommandStatus {
  PENDING = 'pending',
  SENT = 'sent',
  EXECUTING = 'executing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  TIMEOUT = 'timeout',
}

@Entity('iot_devices')
@Index(['organization_id', 'device_id'], { unique: true })
@Index(['organization_id', 'type', 'status'])
@Index(['organization_id', 'gateway_id'])
@Index(['organization_id', 'location_id'])
export class IoTDevice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  device_id: string; // Unique device identifier (MAC, IMEI, serial)

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: DeviceType,
  })
  type: DeviceType;

  @Column({ length: 100, nullable: true })
  model: string;

  @Column({ length: 100, nullable: true })
  manufacturer: string;

  @Column({ length: 100, nullable: true })
  firmware_version: string;

  @Column({ length: 100, nullable: true })
  hardware_version: string;

  @Column({ length: 100, nullable: true })
  serial_number: string;

  @Column({
    type: 'simple-enum',
    enum: DeviceStatus,
    default: DeviceStatus.PROVISIONING,
  })
  status: DeviceStatus;

  @Column({
    type: 'simple-enum',
    enum: ConnectivityType,
  })
  connectivity: ConnectivityType;

  @Column({ type: 'simple-json', nullable: true })
  network_config: {
    ip_address?: string;
    mac_address?: string;
    ssid?: string;
    apn?: string;
    imei?: string;
    iccid?: string;
    gateway_id?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  location: {
    warehouse_id?: string;
    zone_id?: string;
    location_id?: string;
    coordinates?: { x: number; y: number; z: number };
    latitude?: number;
    longitude?: number;
    altitude?: number;
    zone_name?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  sensors: Array<{
    sensor_id: string;
    name: string;
    type: TelemetryDataType;
    unit: string;
    min_range?: number;
    max_range?: number;
    accuracy?: number;
    sampling_rate_hz?: number;
    threshold_min?: number;
    threshold_max?: number;
    enabled: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  actuators: Array<{
    actuator_id: string;
    name: string;
    type: string;
    capabilities: string[];
    enabled: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  power: {
    source: 'battery' | 'mains' | 'solar' | 'poe' | 'energy_harvesting';
    battery_type?: string;
    battery_capacity_mah?: number;
    voltage?: number;
    power_consumption_watts?: number;
    sleep_mode?: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  security: {
    encryption: 'none' | 'tls' | 'dtls' | 'oscore' | 'custom';
    authentication: 'none' | 'psk' | 'certificate' | 'oauth' | 'jwt' | 'custom';
    certificate_id?: string;
    key_rotation_enabled: boolean;
    last_key_rotation?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  provisioning: {
    method: 'manual' | 'dps' | 'qr_code' | 'nfc' | 'bluetooth' | 'zero_touch';
    provisioned_at?: string;
    provisioned_by?: string;
    ownership_token?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  edge_computing: {
    enabled: boolean;
    runtime?: 'aws_greengrass' | 'azure_iot_edge' | 'google_cloud_iot_edge' | 'custom';
    modules?: Array<{
      name: string;
      version: string;
      config: Record<string, any>;
    }>;
  };

  @Column({ nullable: true })
  last_seen_at: Date;

  @Column({ nullable: true })
  last_telemetry_at: Date;

  @Column({ type: 'int', default: 0 })
  telemetry_count: number;

  @Column({ type: 'simple-json', nullable: true })
  health: {
    cpu_usage_pct?: number;
    memory_usage_pct?: number;
    disk_usage_pct?: number;
    signal_strength_dbm?: number;
    battery_level_pct?: number;
    uptime_seconds?: number;
    error_count?: number;
    last_error?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('iot_telemetry')
@Index(['organization_id', 'device_id', 'timestamp'])
@Index(['organization_id', 'data_type', 'timestamp'])
@Index(['organization_id', 'timestamp'])
export class IoTTelemetry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  device_id: string;

  @ManyToOne(() => IoTDevice)
  @JoinColumn({ name: 'device_id' })
  device: IoTDevice;

  @Column()
  timestamp: Date;

  @Column({
    type: 'simple-enum',
    enum: TelemetryDataType,
  })
  data_type: TelemetryDataType;

  @Column({ length: 50 })
  sensor_id: string;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  value: number;

  @Column({ length: 20 })
  unit: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    quality?: 'good' | 'uncertain' | 'bad';
    location?: { x: number; y: number; z: number };
    tags?: string[];
    raw_value?: number;
    converted_value?: number;
    conversion_formula?: string;
  };

  @CreateDateColumn()
  created_at: Date;
}

@Entity('iot_alerts')
@Index(['organization_id', 'device_id', 'status'])
@Index(['organization_id', 'severity', 'status'])
@Index(['organization_id', 'triggered_at'])
export class IoTAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  device_id: string;

  @ManyToOne(() => IoTDevice)
  @JoinColumn({ name: 'device_id' })
  device: IoTDevice;

  @Column({ length: 100 })
  alert_id: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: AlertSeverity,
  })
  severity: AlertSeverity;

  @Column({
    type: 'simple-enum',
    enum: AlertStatus,
    default: AlertStatus.ACTIVE,
  })
  status: AlertStatus;

  @Column({ type: 'simple-json' })
  rule: {
    id: string;
    name: string;
    condition: string;
    threshold: number;
    duration_seconds?: number;
    data_type: TelemetryDataType;
    sensor_id: string;
  };

  @Column({ type: 'simple-json' })
  trigger_data: {
    value: number;
    threshold: number;
    unit: string;
    timestamp: string;
  };

  @Column({ nullable: true })
  triggered_at: Date;

  @Column({ nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'acknowledged_by_id' })
  acknowledged_by: User;

  @Column({ nullable: true })
  resolved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  resolved_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'resolved_by_id' })
  resolved_by: User;

  @Column({ type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ type: 'simple-json', nullable: true })
  notifications_sent: Array<{
    channel: string;
    recipient: string;
    sent_at: string;
    status: 'sent' | 'failed';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  escalation: Array<{
    level: number;
    notified_at: string;
    recipients: string[];
  }>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('iot_device_commands')
@Index(['organization_id', 'device_id', 'status'])
@Index(['organization_id', 'command_type', 'status'])
export class IoTDeviceCommand {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  device_id: string;

  @ManyToOne(() => IoTDevice)
  @JoinColumn({ name: 'device_id' })
  device: IoTDevice;

  @Column({ length: 100 })
  command_id: string;

  @Column({ length: 100 })
  command_type: string;

  @Column({ type: 'simple-json' })
  payload: Record<string, any>;

  @Column({
    type: 'simple-enum',
    enum: CommandStatus,
    default: CommandStatus.PENDING,
  })
  status: CommandStatus;

  @Column({ nullable: true })
  sent_at: Date;

  @Column({ nullable: true })
  executed_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  response: {
    success: boolean;
    data?: Record<string, any>;
    error?: string;
    execution_time_ms?: number;
  };

  @Column({ type: 'uuid', nullable: true })
  issued_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'issued_by_id' })
  issued_by: User;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ nullable: true })
  timeout_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('iot_digital_twins')
@Index(['organization_id', 'twin_id'], { unique: true })
@Index(['organization_id', 'type', 'status'])
@Index(['organization_id', 'template_id'])
export class IoTDigitalTwin {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  twin_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: TwinType,
  })
  type: TwinType;

  @Column({
    type: 'simple-enum',
    enum: TwinStatus,
    default: TwinStatus.DESIGN,
  })
  status: TwinStatus;

  @Column({ type: 'uuid', nullable: true })
  template_id: string;

  @Column({ type: 'simple-json' })
  model: {
    geometry: {
      format: 'gltf' | 'usd' | 'obj' | 'stl' | 'custom';
      url: string;
      version: string;
      lod_levels?: number;
    };
    physics: {
      mass?: number;
      dimensions?: { length: number; width: number; height: number };
      material_properties?: Record<string, any>;
      constraints?: string[];
    };
    behavior: {
      state_machine?: Record<string, any>;
      rules_engine?: Record<string, any>;
      ml_models?: Array<{ name: string; version: string; endpoint: string }>;
    };
    interfaces: Array<{
      name: string;
      type: 'input' | 'output' | 'bidirectional';
      data_type: string;
      protocol: string;
      endpoint: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  real_time_data: {
    connected_devices: string[];
    data_mapping: Record<string, { device_id: string; sensor_id: string; transformation?: string }>;
    sync_frequency_seconds: number;
    last_sync: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  simulation: {
    enabled: boolean;
    engine: 'unity' | 'unreal' | 'omniverse' | 'custom' | 'webgl';
    scenarios: Array<{
      id: string;
      name: string;
      type: SimulationType;
      parameters: Record<string, any>;
      results?: Record<string, any>;
      status: 'pending' | 'running' | 'completed' | 'failed';
      started_at?: string;
      completed_at?: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  analytics: {
    kpis: Array<{
      name: string;
      formula: string;
      unit: string;
      thresholds: { warning: number; critical: number };
      current_value?: number;
      trend?: 'up' | 'down' | 'stable';
    }>;
    predictions: Array<{
      name: string;
      model: string;
      horizon: string;
      confidence: number;
      predictions: Array<{ timestamp: string; value: number; lower_bound?: number; upper_bound?: number }>;
    }>;
    anomalies: Array<{
      detected_at: string;
      type: string;
      severity: AlertSeverity;
      description: string;
      affected_components: string[];
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  visualization: {
    views: Array<{
      name: string;
      camera_position: { x: number; y: number; z: number };
      camera_target: { x: number; y: number; z: number };
      layers: string[];
      annotations: Array<{ position: { x: number; y: number; z: number }; text: string; type: string }>;
    }>;
    ar_vr_support: {
      ar_enabled: boolean;
      vr_enabled: boolean;
      markers?: string[];
    };
  };

  @Column({ type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('iot_twin_templates')
@Index(['organization_id', 'name', 'version'], { unique: true })
@Index(['organization_id', 'type', 'is_active'])
export class IoTTwinTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 50 })
  version: string;

  @Column({
    type: 'simple-enum',
    enum: TwinType,
  })
  type: TwinType;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json' })
  model_template: IoTDigitalTwin['model'];

  @Column({ type: 'simple-json', nullable: true })
  default_simulation: IoTDigitalTwin['simulation'];

  @Column({ type: 'simple-json', nullable: true })
  default_analytics: IoTDigitalTwin['analytics'];

  @Column({ type: 'simple-json', nullable: true })
  parameters: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'array' | 'object';
    default_value: any;
    required: boolean;
    description?: string;
    validation?: Record<string, any>;
  }>;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('iot_edge_modules')
@Index(['organization_id', 'device_id', 'name'])
@Index(['organization_id', 'runtime', 'status'])
export class IoTEdgeModule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  device_id: string;

  @ManyToOne(() => IoTDevice)
  @JoinColumn({ name: 'device_id' })
  device: IoTDevice;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'varchar', length: 100 })
  runtime: 'aws_greengrass' | 'azure_iot_edge' | 'google_cloud_iot_edge' | 'custom' | 'docker' | 'k3s';

  @Column({ type: 'simple-json' })
  image: {
    registry: string;
    repository: string;
    tag: string;
    digest?: string;
    pull_policy: 'always' | 'if_not_present' | 'never';
  };

  @Column({ type: 'simple-json', nullable: true })
  config: {
    environment_variables: Record<string, string>;
    volumes: Array<{ host_path: string; container_path: string; read_only: boolean }>;
    ports: Array<{ container_port: number; host_port?: number; protocol: 'tcp' | 'udp' }>;
    resources: {
      cpu_limit?: string;
      memory_limit?: string;
      gpu_limit?: number;
    };
    restart_policy: 'always' | 'on_failure' | 'unless_stopped' | 'no';
  };

  @Column({ type: 'simple-json', nullable: true })
  desired_properties: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  reported_properties: Record<string, any>;

  @Column({ type: 'varchar', default: 'deploying' })
  status: 'deploying' | 'running' | 'stopped' | 'failed' | 'updating';

  @Column({ nullable: true })
  deployed_at: Date;

  @Column({ nullable: true })
  last_heartbeat: Date;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('iot_analytics_jobs')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'scheduled_at'])
export class IoTAnalyticsJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 100 })
  type: 'aggregation' | 'anomaly_detection' | 'predictive_maintenance' | 'optimization' | 'report' | 'ml_training' | 'ml_inference' | 'custom';

  @Column({ type: 'simple-json' })
  config: {
    input_sources: Array<{ type: 'telemetry' | 'device' | 'twin' | 'external'; query: string }>;
    processing: {
      engine: 'flink' | 'spark' | 'kafka_streams' | 'custom' | 'python' | 'sql';
      logic: string;
      window?: { type: 'tumbling' | 'sliding' | 'session'; size: string };
    };
    output: {
      type: 'telemetry' | 'alert' | 'twin_update' | 'notification' | 'storage' | 'api';
      destination: string;
    };
    schedule: {
      type: 'continuous' | 'cron' | 'event_driven' | 'manual';
      cron_expression?: string;
      event_trigger?: string;
    };
  };

  @Column({ type: 'varchar', default: 'active' })
  status: 'active' | 'paused' | 'completed' | 'failed' | 'draft';

  @Column({ nullable: true })
  last_run_at: Date;

  @Column({ nullable: true })
  next_run_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  last_run_result: {
    status: 'success' | 'failed' | 'partial';
    records_processed: number;
    duration_seconds: number;
    output_preview?: any;
    error?: string;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('iot_fleet_management')
@Index(['organization_id', 'fleet_id'], { unique: true })
@Index(['organization_id', 'status'])
export class IoTFleetManagement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  fleet_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json' })
  device_selection: {
    criteria: {
      types?: DeviceType[];
      statuses?: DeviceStatus[];
      tags?: string[];
      locations?: string[];
      firmware_versions?: string[];
    };
    dynamic: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  deployment_policy: {
    strategy: 'rolling' | 'blue_green' | 'canary' | 'all_at_once';
    batch_size: number;
    rollout_percentage: number;
    health_check_interval_seconds: number;
    rollback_on_failure: boolean;
    max_failure_rate: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  monitoring: {
    metrics: string[];
    alert_rules: string[];
    dashboard_url?: string;
  };

  @Column({ type: 'varchar', default: 'active' })
  status: 'active' | 'paused' | 'draining' | 'decommissioned';

  @Column({ type: 'simple-json', nullable: true })
  statistics: {
    total_devices: number;
    online_devices: number;
    offline_devices: number;
    error_devices: number;
    avg_firmware_version?: string;
    last_deployment?: string;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}