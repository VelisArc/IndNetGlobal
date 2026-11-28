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
  OneToOne,
} from 'typeorm';
import { DeviceTemplateEntity } from './device-template.entity';
import { GatewayEntity } from './gateway.entity';
import { DataStreamEntity } from './data-stream.entity';
import { DeviceCommandEntity } from './device-command.entity';
import { DeviceGroupEntity } from './device-group.entity';
import { FirmwareEntity } from './firmware.entity';
import { DeviceType } from './device.enums';

export { DeviceType } from './device.enums';

export enum DeviceStatus {
  PROVISIONED = 'provisioned',
  ACTIVATED = 'activated',
  ONLINE = 'online',
  OFFLINE = 'offline',
  MAINTENANCE = 'maintenance',
  ERROR = 'error',
  DECOMMISSIONED = 'decommissioned',
  QUARANTINED = 'quarantined',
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
  ZWAVE = 'zwave',
  BLE = 'ble',
  THREAD = 'thread',
  MATTER = 'matter',
  SATELLITE = 'satellite',
  WIRED_SERIAL = 'wired_serial',
  CUSTOM = 'custom',
}

export enum ProvisioningStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REVOKED = 'revoked',
}

export interface DeviceLocation {
  latitude: number;
  longitude: number;
  altitude?: number;
  accuracy?: number;
  address?: string;
  timezone?: string;
  indoor?: {
    buildingId: string;
    floorId: string;
    roomId: string;
    x: number;
    y: number;
    z: number;
  };
}

export interface DeviceConfiguration {
  samplingRate?: number;
  reportingInterval?: number;
  thresholdAlerts?: Array<{
    metric: string;
    condition: 'gt' | 'lt' | 'eq' | 'gte' | 'lte';
    value: number;
    severity: 'info' | 'warning' | 'critical';
  }>;
  dataRetentionDays?: number;
  compressionEnabled?: boolean;
  encryptionEnabled?: boolean;
  customConfig?: Record<string, any>;
}

export interface DeviceCredentials {
  type: 'x509' | 'symmetric_key' | 'token' | 'username_password' | 'oauth' | 'api_key';
  credentials: Record<string, string>;
  certificateThumbprint?: string;
  expiresAt?: Date;
  rotationPolicy?: {
    enabled: boolean;
    intervalDays: number;
    gracePeriodDays: number;
  };
}

export interface DeviceMetrics {
  lastSeen?: Date;
  uptimePercentage?: number;
  messagesSent?: number;
  messagesReceived?: number;
  bytesSent?: number;
  bytesReceived?: number;
  errorCount?: number;
  lastError?: string;
  lastErrorAt?: Date;
  firmwareVersion?: string;
  hardwareVersion?: string;
  batteryLevel?: number;
  signalStrength?: number;
  cpuUsage?: number;
  memoryUsage?: number;
  diskUsage?: number;
  temperature?: number;
}

@Entity('iot_devices')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['gatewayId'])
@Index(['templateId'])
@Index(['externalId'], { unique: true })
@Index(['serialNumber'])
export class DeviceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column({ name: 'external_id', unique: true })
  externalId: string;

  @Column({ name: 'serial_number', nullable: true })
  serialNumber: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DeviceType })
  type: DeviceType;

  @Column({ type: 'enum', enum: DeviceStatus, default: DeviceStatus.PROVISIONED })
  status: DeviceStatus;

  @Column({ name: 'template_id', nullable: true })
  templateId: string;

  @Column({ name: 'gateway_id', nullable: true })
  gatewayId: string;

  @Column({ type: 'enum', enum: ConnectivityType, nullable: true })
  connectivityType: ConnectivityType;

  @Column({ name: 'connectivity_config', type: 'jsonb', nullable: true })
  connectivityConfig: Record<string, any>;

  @Column({ name: 'location', type: 'jsonb', nullable: true })
  location: DeviceLocation;

  @Column({ name: 'configuration', type: 'jsonb', nullable: true })
  configuration: DeviceConfiguration;

  @Column({ name: 'credentials', type: 'jsonb', nullable: true })
  credentials: DeviceCredentials;

  @Column({ name: 'provisioning_status', type: 'enum', enum: ProvisioningStatus, default: ProvisioningStatus.PENDING })
  provisioningStatus: ProvisioningStatus;

  @Column({ name: 'activated_at', type: 'timestamptz', nullable: true })
  activatedAt: Date;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date;

  @Column({ name: 'metrics', type: 'jsonb', nullable: true })
  metrics: DeviceMetrics;

  @Column({ name: 'current_state', type: 'jsonb', nullable: true })
  currentState: Record<string, any>;

  @Column({ name: 'tags', type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'digital_twin_id', nullable: true })
  digitalTwinId: string;

  @Column({ name: 'digital_twin_asset_id', nullable: true })
  digitalTwinAssetId: string;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @Column({ name: 'owned_by', nullable: true })
  ownedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date;

  @ManyToOne(() => DeviceTemplateEntity, (template) => template.devices)
  @JoinColumn({ name: 'template_id' })
  template: DeviceTemplateEntity;

  @ManyToOne(() => GatewayEntity, (gateway) => gateway.devices)
  @JoinColumn({ name: 'gateway_id' })
  gateway: GatewayEntity;

  @OneToMany(() => DataStreamEntity, (stream) => stream.device)
  dataStreams: DataStreamEntity[];

  @OneToMany(() => DeviceCommandEntity, (command) => command.device)
  commands: DeviceCommandEntity[];

  @OneToMany(() => DeviceGroupEntity, (group) => group.devices)
  groups: DeviceGroupEntity[];

  @ManyToOne(() => FirmwareEntity, (firmware) => firmware.devices)
  @JoinColumn({ name: 'current_firmware_id' })
  currentFirmware: FirmwareEntity;

  @Column({ name: 'current_firmware_id', nullable: true })
  currentFirmwareId: string;

}
