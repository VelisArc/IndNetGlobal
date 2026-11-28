import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { DeviceEntity } from './device.entity';

export enum GatewayStatus {
  PROVISIONED = 'provisioned',
  ONLINE = 'online',
  OFFLINE = 'offline',
  MAINTENANCE = 'maintenance',
  ERROR = 'error',
  DECOMMISSIONED = 'decommissioned',
}

export enum GatewayType {
  EDGE_GATEWAY = 'edge_gateway',
  CLOUD_GATEWAY = 'cloud_gateway',
  PROTOCOL_GATEWAY = 'protocol_gateway',
  INDUSTRIAL_GATEWAY = 'industrial_gateway',
  VEHICLE_GATEWAY = 'vehicle_gateway',
  CUSTOM = 'custom',
}

export interface GatewayHardware {
  manufacturer: string;
  model: string;
  serialNumber: string;
  cpu: string;
  memory: string;
  storage: string;
  os: string;
  osVersion: string;
  interfaces: Array<{
    name: string;
    type: 'ethernet' | 'wifi' | 'cellular' | 'serial' | 'usb' | 'can' | 'gpio' | 'i2c' | 'spi';
    config?: Record<string, any>;
  }>;
}

export interface GatewaySoftware {
  runtime: string;
  runtimeVersion: string;
  applications: Array<{
    name: string;
    version: string;
    status: 'running' | 'stopped' | 'error';
    config?: Record<string, any>;
  }>;
  protocolAdapters: Array<{
    name: string;
    protocol: string;
    version: string;
    config: Record<string, any>;
  }>;
}

export interface GatewayConnectivity {
  primary: {
    type: 'ethernet' | 'wifi' | 'cellular' | 'satellite';
    config: Record<string, any>;
  };
  fallback?: {
    type: 'ethernet' | 'wifi' | 'cellular' | 'satellite';
    config: Record<string, any>;
  };
  vpn?: {
    enabled: boolean;
    config: Record<string, any>;
  };
  firewall?: {
    enabled: boolean;
    rules: Array<{
      action: 'allow' | 'deny';
      protocol: string;
      port: number;
      source: string;
      destination: string;
    }>;
  };
}

export interface GatewayMetrics {
  lastSeen?: Date;
  uptimePercentage?: number;
  cpuUsage?: number;
  memoryUsage?: number;
  diskUsage?: number;
  networkIn?: number;
  networkOut?: number;
  connectedDevices?: number;
  messagesProcessed?: number;
  errors?: number;
  temperature?: number;
}

@Entity('iot_gateways')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['serialNumber'], { unique: true })
@Index(['externalId'], { unique: true })
export class GatewayEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column({ name: 'external_id', unique: true })
  externalId: string;

  @Column({ name: 'serial_number', unique: true })
  serialNumber: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: GatewayType })
  type: GatewayType;

  @Column({ type: 'enum', enum: GatewayStatus, default: GatewayStatus.PROVISIONED })
  status: GatewayStatus;

  @Column({ type: 'jsonb', nullable: true })
  hardware: GatewayHardware;

  @Column({ type: 'jsonb', nullable: true })
  software: GatewaySoftware;

  @Column({ type: 'jsonb', nullable: true })
  connectivity: GatewayConnectivity;

  @Column({ name: 'location', type: 'jsonb', nullable: true })
  location: {
    latitude: number;
    longitude: number;
    address?: string;
    timezone?: string;
  };

  @Column({ name: 'configuration', type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ name: 'tags', type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date;

  @Column({ name: 'metrics', type: 'jsonb', nullable: true })
  metrics: GatewayMetrics;

  @Column({ name: 'firmware_version', nullable: true })
  firmwareVersion: string;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date;

  @OneToMany(() => DeviceEntity, (device) => device.gateway)
  devices: DeviceEntity[];
}
