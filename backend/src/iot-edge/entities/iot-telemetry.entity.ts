import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { IotDevice } from './iot-device.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum TelemetryDataType {
  NUMERIC = 'numeric',
  STRING = 'string',
  BOOLEAN = 'boolean',
  JSON = 'json',
  BINARY = 'binary',
  LOCATION = 'location',
  IMAGE = 'image',
  VIDEO = 'video',
  AUDIO = 'audio',
}

@Entity('iot_telemetry')
@Index(['organization_id', 'device_id', 'timestamp'])
@Index(['device_id', 'timestamp'])
@Index(['metric_name', 'timestamp'])
@Index(['timestamp'])
// ('RANGE', 'timestamp') partitioning removed: unsupported by this TypeORM version
export class IotTelemetry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  device_id: string;

  @ManyToOne(() => IotDevice, (device) => device.telemetry, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device: IotDevice;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  metric_name: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  metric_category: string;

  @Column({ type: 'simple-enum', enum: TelemetryDataType, default: TelemetryDataType.NUMERIC })
  data_type: TelemetryDataType;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  value_numeric: number;

  @Column({ type: 'text', nullable: true })
  value_string: string;

  @Column({ type: 'boolean', nullable: true })
  value_boolean: boolean;

  @Column({ type: 'simple-json', nullable: true })
  value_json: any;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unit: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    quality?: 'good' | 'uncertain' | 'bad';
    source?: 'sensor' | 'calculated' | 'manual' | 'estimated';
    sensor_id?: string;
    sensor_index?: number;
    aggregation?: 'raw' | 'min' | 'max' | 'avg' | 'sum' | 'count' | 'first' | 'last';
    interval_seconds?: number;
    location?: { lat: number; lng: number; alt?: number };
    tags?: Record<string, string>;
  };

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  min_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  max_value: number;

  @Column({ type: 'int', nullable: true })
  sample_count: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, nullable: true })
  standard_deviation: number;

  @Column({ type: Date, nullable: true })
  window_start: Date;

  @Column({ type: Date, nullable: true })
  window_end: Date;

  @CreateDateColumn()
  @Index()
  timestamp: Date;
}