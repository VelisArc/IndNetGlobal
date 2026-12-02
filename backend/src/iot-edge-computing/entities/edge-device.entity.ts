import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum DeviceStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  OFFLINE = 'offline',
  MAINTENANCE = 'maintenance',
  DECOMMISSIONED = 'decommissioned',
  ERROR = 'error',
}

export enum DeviceType {
  GATEWAY = 'gateway',
  SENSOR = 'sensor',
  ACTUATOR = 'actuator',
  CAMERA = 'camera',
  PLC = 'plc',
  RFID = 'rfid',
  BEACON = 'beacon',
}

export enum ConnectionType {
  WIFI = 'wifi',
  ETHERNET = 'ethernet',
  CELLULAR = 'cellular',
  LORAWAN = 'lorawan',
  ZIGBEE = 'zigbee',
  BLUETOOTH = 'bluetooth',
  SATELLITE = 'satellite',
}

@Entity({ name: 'iot_edge_device' })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'device_type'])
@Index(['organization_id', 'location'])
@Index(['device_id'], { unique: true, where: '"is_active" = true' })
export class EdgeDevice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'varchar', length: 200, name: 'device_id', unique: true })
  deviceId: string;

  @Column({ type: 'varchar', length: 200, name: 'name' })
  name: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: DeviceType,
    name: 'device_type',
  })
  deviceType: DeviceType;

  @Column({
    type: 'enum',
    enum: DeviceStatus,
    name: 'status',
    default: DeviceStatus.INACTIVE,
  })
  status: DeviceStatus;

  @Column({
    type: 'enum',
    enum: ConnectionType,
    name: 'connection_type',
  })
  connectionType: ConnectionType;

  @Column({ type: 'varchar', length: 500, name: 'endpoint_url', nullable: true })
  endpointUrl: string | null;

  @Column({ type: 'jsonb', name: 'capabilities', default: '[]' })
  capabilities: string[];

  @Column({ type: 'jsonb', name: 'configuration', default: '{}' })
  configuration: Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'location', default: '{}' })
  location: {
    latitude?: number;
    longitude?: number;
    altitude?: number;
    address?: string;
    site?: string;
    floor?: string;
    zone?: string;
  };

  @Column({ type: 'varchar', length: 100, name: 'firmware_version', nullable: true })
  firmwareVersion: string | null;

  @Column({ type: 'varchar', length: 100, name: 'software_version', nullable: true })
  softwareVersion: string | null;

  @Column({ type: 'varchar', length: 100, name: 'hardware_model', nullable: true })
  hardwareModel: string | null;

  @Column({ type: 'jsonb', name: 'tags', default: '[]' })
  tags: string[];

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'timestamp with time zone', name: 'last_heartbeat', nullable: true })
  lastHeartbeat: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'last_online', nullable: true })
  lastOnline: Date | null;

  @Column({ type: 'boolean', name: 'is_active', default: true })
  isActive: boolean;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
