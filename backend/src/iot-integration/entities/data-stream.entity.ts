import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { DeviceEntity } from './device.entity';

export enum DataStreamType {
  TELEMETRY = 'telemetry',
  EVENT = 'event',
  STATE = 'state',
  COMMAND = 'command',
  RESPONSE = 'response',
  LOG = 'log',
  METRIC = 'metric',
  ALERT = 'alert',
  FIRMWARE = 'firmware',
  CONFIGURATION = 'configuration',
  DIAGNOSTIC = 'diagnostic',
  LOCATION = 'location',
  IMAGE = 'image',
  VIDEO = 'video',
  AUDIO = 'audio',
  CUSTOM = 'custom',
}

export enum DataStreamEncoding {
  JSON = 'json',
  PROTOBUF = 'protobuf',
  MSGPACK = 'msgpack',
  CBOR = 'cbor',
  AVRO = 'avro',
  PLAIN_TEXT = 'plain_text',
  BINARY = 'binary',
  BASE64 = 'base64',
}

export enum DataStreamStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PAUSED = 'paused',
  ERROR = 'error',
}

export interface DataStreamSchema {
  type: 'object' | 'array' | 'number' | 'string' | 'boolean';
  properties?: Record<string, DataStreamSchema>;
  items?: DataStreamSchema;
  required?: string[];
  enum?: any[];
  format?: string;
  unit?: string;
  description?: string;
  examples?: any[];
}

export interface DataStreamRouting {
  destinations: Array<{
    type: 'kafka' | 'mqtt' | 'http' | 'websocket' | 'timeseries_db' | 'cold_storage' | 'stream_processor' | 'alerting' | 'ml_pipeline';
    config: Record<string, any>;
    filter?: string;
    transform?: string;
  }>;
  partitioning?: {
    strategy: 'device_id' | 'metric_name' | 'time' | 'custom';
    key?: string;
  };
  sampling?: {
    enabled: boolean;
    rate: number;
    method: 'random' | 'systematic' | 'adaptive';
  };
}

@Entity('iot_data_streams')
@Index(['deviceId', 'name'], { unique: true })
@Index(['deviceId', 'type'])
@Index(['status'])
export class DataStreamEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'device_id' })
  deviceId: string;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: DataStreamType })
  type: DataStreamType;

  @Column({ type: 'enum', enum: DataStreamEncoding, default: DataStreamEncoding.JSON })
  encoding: DataStreamEncoding;

  @Column({ type: 'enum', enum: DataStreamStatus, default: DataStreamStatus.ACTIVE })
  status: DataStreamStatus;

  @Column({ type: 'jsonb', nullable: true })
  schema: DataStreamSchema;

  @Column({ name: 'sample_rate', nullable: true })
  sampleRate: number;

  @Column({ name: 'reporting_interval', nullable: true })
  reportingInterval: number;

  @Column({ type: 'jsonb', nullable: true })
  routing: DataStreamRouting;

  @Column({ name: 'retention_days', default: 30 })
  retentionDays: number;

  @Column({ name: 'compression_enabled', default: false })
  compressionEnabled: boolean;

  @Column({ name: 'encryption_enabled', default: false })
  encryptionEnabled: boolean;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => DeviceEntity, (device) => device.dataStreams)
  @JoinColumn({ name: 'device_id' })
  device: DeviceEntity;
}
