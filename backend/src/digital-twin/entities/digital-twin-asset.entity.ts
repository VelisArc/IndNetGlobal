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
import { DigitalTwinEntity } from './digital-twin.entity';
import { DigitalTwinTelemetryEntity } from './digital-twin-telemetry.entity';

export enum AssetType {
  EQUIPMENT = 'equipment',
  MACHINE = 'machine',
  CONVEYOR = 'conveyor',
  ROBOT = 'robot',
  VEHICLE = 'vehicle',
  SENSOR = 'sensor',
  ACTUATOR = 'actuator',
  CONTROLLER = 'controller',
  WORKSTATION = 'workstation',
  STORAGE_UNIT = 'storage_unit',
  TOOL = 'tool',
  FIXTURE = 'fixture',
  INFRASTRUCTURE = 'infrastructure',
  CUSTOM = 'custom',
}

export enum AssetStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  FAULT = 'fault',
  DECOMMISSIONED = 'decommissioned',
  COMMISSIONING = 'commissioning',
  TESTING = 'testing',
}

export enum AssetCriticality {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export interface AssetGeometry {
  type: 'point' | 'line' | 'polygon' | 'box' | 'cylinder' | 'mesh';
  coordinates?: number[][];
  dimensions?: { x: number; y: number; z: number };
  rotation?: { x: number; y: number; z: number };
  meshUrl?: string;
  color?: string;
  opacity?: number;
}

export interface AssetProperties {
  manufacturer?: string;
  model?: string;
  serialNumber?: string;
  firmwareVersion?: string;
  hardwareVersion?: string;
  installationDate?: string;
  warrantyExpiry?: string;
  specifications?: Record<string, any>;
  operatingParameters?: Record<string, { min: number; max: number; unit: string }>;
  maintenanceSchedule?: Array<{
    type: string;
    intervalDays: number;
    lastPerformed?: string;
    nextDue?: string;
  }>;
  customAttributes?: Record<string, any>;
}

export interface AssetConnectivity {
  protocol: 'mqtt' | 'opcua' | 'modbus' | 'http' | 'websocket' | 'kafka' | 'custom';
  endpoint: string;
  authentication?: {
    type: 'none' | 'username_password' | 'certificate' | 'token' | 'api_key';
    credentials?: Record<string, string>;
  };
  topicMapping?: Record<string, string>;
  pollingIntervalMs?: number;
  retryPolicy?: {
    maxRetries: number;
    backoffMs: number;
  };
}

@Entity('digital_twin_assets')
@Index(['digitalTwinId', 'status'])
@Index(['digitalTwinId', 'type'])
@Index(['externalId'])
export class DigitalTwinAssetEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'digital_twin_id' })
  digitalTwinId: string;

  @Column({ name: 'external_id', nullable: true, unique: true })
  externalId: string;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: AssetType })
  type: AssetType;

  @Column({ type: 'enum', enum: AssetStatus, default: AssetStatus.ACTIVE })
  status: AssetStatus;

  @Column({ type: 'enum', enum: AssetCriticality, default: AssetCriticality.MEDIUM })
  criticality: AssetCriticality;

  @Column({ type: 'jsonb', nullable: true })
  geometry: AssetGeometry;

  @Column({ type: 'jsonb', nullable: true })
  properties: AssetProperties;

  @Column({ type: 'jsonb', nullable: true })
  connectivity: AssetConnectivity;

  @Column({ name: 'parent_asset_id', nullable: true })
  parentAssetId: string;

  @Column({ name: 'location_x', type: 'decimal', precision: 10, scale: 3, nullable: true })
  locationX: number;

  @Column({ name: 'location_y', type: 'decimal', precision: 10, scale: 3, nullable: true })
  locationY: number;

  @Column({ name: 'location_z', type: 'decimal', precision: 10, scale: 3, nullable: true })
  locationZ: number;

  @Column({ name: 'zone_id', nullable: true })
  zoneId: string;

  @Column({ name: 'last_telemetry_at', type: 'timestamptz', nullable: true })
  lastTelemetryAt: Date;

  @Column({ name: 'telemetry_count', default: 0 })
  telemetryCount: number;

  @Column({ type: 'jsonb', nullable: true })
  currentState: Record<string, any>;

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

  @ManyToOne(() => DigitalTwinEntity, (twin) => twin.assets)
  @JoinColumn({ name: 'digital_twin_id' })
  digitalTwin: DigitalTwinEntity;

  @ManyToOne(() => DigitalTwinAssetEntity, (asset) => asset.childAssets)
  @JoinColumn({ name: 'parent_asset_id' })
  parentAsset: DigitalTwinAssetEntity;

  @OneToMany(() => DigitalTwinAssetEntity, (asset) => asset.parentAsset)
  childAssets: DigitalTwinAssetEntity[];

  @OneToMany(() => DigitalTwinTelemetryEntity, (telemetry) => telemetry.asset)
  telemetry: DigitalTwinTelemetryEntity[];
}
