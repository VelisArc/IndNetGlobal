import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DEVICE_STATUS = [
  'online',
  'offline',
  'maintenance',
  'error',
  'decommissioned',
] as const;
export type DeviceStatus = (typeof DEVICE_STATUS)[number];

export const DEVICE_TYPE = [
  'sensor',
  'actuator',
  'gateway',
  'controller',
  'camera',
  'rfid_reader',
  'weigh_scale',
  'thermostat',
  'meter',
  'plc',
] as const;
export type DeviceType = (typeof DEVICE_TYPE)[number];

export interface DeviceTelemetry {
  timestamp: string;
  values: Record<string, unknown>;
  quality: number;
}

export interface DeviceConfiguration {
  polling_interval_seconds: number;
  alert_thresholds: Record<string, number>;
  calibration_offset: Record<string, number>;
  firmware_version: string;
}

@Entity('iot_devices')
@Index('IDX_iot_device_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_iot_device_org_type', [
  'organization_id',
  'device_type',
])
@Index('IDX_iot_device_org_facility', [
  'organization_id',
  'facility_id',
])
export class IoTDevice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  device_id: string;

  @Column({ length: 200 })
  device_name: string;

  @Column({ type: 'varchar', length: 40 })
  device_type: DeviceType;

  @Column({ type: 'varchar', length: 40, default: 'offline' })
  status: DeviceStatus;

  @Column({ length: 200, nullable: true })
  facility_id: string | null;

  @Column({ length: 200, nullable: true })
  facility_name: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  location: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: DeviceConfiguration;

  @Column({ type: 'simple-json', default: '[]' })
  telemetry: DeviceTelemetry[];

  @Column({ type: 'simple-json', default: '{}' })
  capabilities: Record<string, unknown>;

  @Column({ type: 'text', nullable: true })
  ip_address: string | null;

  @Column({ type: 'text', nullable: true })
  mac_address: string | null;

  @Column({ type: 'text', nullable: true })
  firmware_version: string | null;

  @Column({ type: Date, nullable: true })
  last_seen_at: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ name: 'alerts', type: 'jsonb', nullable: true })
  alerts: any;
  @Column({ name: 'commands', type: 'jsonb', nullable: true })
  commands: any;
  @Column({ name: 'gateway', type: 'jsonb', nullable: true })
  gateway: any;
}

export { IoTDevice as IotDevice };

export enum IotDeviceType {
  SENSOR = 'sensor',
  ACTUATOR = 'actuator',
  GATEWAY = 'gateway',
  CONTROLLER = 'controller',
  CAMERA = 'camera',
  RFID_READER = 'rfid_reader',
  WEIGH_SCALE = 'weigh_scale',
  THERMOSTAT = 'thermostat',
  METER = 'meter',
  PLC = 'plc',
}

export enum IotDeviceStatus {
  ONLINE = 'online',
  OFFLINE = 'offline',
  MAINTENANCE = 'maintenance',
  ERROR = 'error',
  DECOMMISSIONED = 'decommissioned',
}

export enum IotConnectivityType {
  WIFI = 'wifi',
  ETHERNET = 'ethernet',
  CELLULAR = 'cellular',
  LORAWAN = 'lorawan',
  BLE = 'ble',
  ZIGBEE = 'zigbee',
  SERIAL = 'serial',
  SATELLITE = 'satellite',
}

export enum IotProtocol {
  MQTT = 'mqtt',
  HTTP = 'http',
  HTTPS = 'https',
  COAP = 'coap',
  MODBUS = 'modbus',
  OPCUA = 'opcua',
  WEBSOCKET = 'websocket',
  AMQP = 'amqp',
}
