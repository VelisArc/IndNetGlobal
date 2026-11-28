import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { DigitalTwinAssetEntity } from './digital-twin-asset.entity';

export enum TelemetryDataType {
  NUMERIC = 'numeric',
  BOOLEAN = 'boolean',
  STRING = 'string',
  JSON = 'json',
  ARRAY = 'array',
  GEOPOINT = 'geopoint',
  IMAGE = 'image',
  BINARY = 'binary',
}

export enum TelemetryQuality {
  GOOD = 'good',
  UNCERTAIN = 'uncertain',
  BAD = 'bad',
  MISSING = 'missing',
}

export interface TelemetryMetadata {
  source?: string;
  deviceId?: string;
  sensorId?: string;
  protocol?: string;
  sequenceNumber?: number;
  batchId?: string;
  processingLatencyMs?: number;
  transformationApplied?: string[];
  tags?: Record<string, string>;
}

@Entity('digital_twin_telemetry')
@Index(['assetId', 'timestamp'])
@Index(['assetId', 'metricName', 'timestamp'])
@Index(['digitalTwinId', 'timestamp'])
@Index(['timestamp'])
export class DigitalTwinTelemetryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'digital_twin_id' })
  digitalTwinId: string;

  @Column({ name: 'asset_id' })
  assetId: string;

  @Column({ name: 'metric_name' })
  metricName: string;

  @Column({ name: 'metric_value', type: 'decimal', precision: 20, scale: 6, nullable: true })
  metricValue: number;

  @Column({ name: 'metric_value_text', type: 'text', nullable: true })
  metricValueText: string;

  @Column({ name: 'metric_value_json', type: 'jsonb', nullable: true })
  metricValueJson: Record<string, any>;

  @Column({ type: 'enum', enum: TelemetryDataType, default: TelemetryDataType.NUMERIC })
  dataType: TelemetryDataType;

  @Column({ name: 'unit_of_measure', nullable: true })
  unitOfMeasure: string;

  @Column({ type: 'enum', enum: TelemetryQuality, default: TelemetryQuality.GOOD })
  quality: TelemetryQuality;

  @Column({ type: 'jsonb', nullable: true })
  metadata: TelemetryMetadata;

  @Column({ type: 'timestamptz' })
  timestamp: Date;

  @Column({ name: 'received_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  receivedAt: Date;

  @Column({ name: 'is_anomaly', default: false })
  isAnomaly: boolean;

  @Column({ name: 'anomaly_score', type: 'decimal', precision: 5, scale: 4, nullable: true })
  anomalyScore: number;

  @Column({ name: 'anomaly_details', type: 'jsonb', nullable: true })
  anomalyDetails: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => DigitalTwinAssetEntity, (asset) => asset.telemetry)
  @JoinColumn({ name: 'asset_id' })
  asset: DigitalTwinAssetEntity;
}

@Entity('digital_twin_telemetry_aggregates')
@Index(['assetId', 'metricName', 'windowType', 'windowStart'])
@Index(['digitalTwinId', 'windowType', 'windowStart'])
export class DigitalTwinTelemetryAggregateEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'digital_twin_id' })
  digitalTwinId: string;

  @Column({ name: 'asset_id' })
  assetId: string;

  @Column({ name: 'metric_name' })
  metricName: string;

  @Column({ name: 'window_type' })
  windowType: string;

  @Column({ name: 'window_start', type: 'timestamptz' })
  windowStart: Date;

  @Column({ name: 'window_end', type: 'timestamptz' })
  windowEnd: Date;

  @Column({ name: 'sample_count', type: 'bigint' })
  sampleCount: number;

  @Column({ name: 'min_value', type: 'decimal', precision: 20, scale: 6, nullable: true })
  minValue: number;

  @Column({ name: 'max_value', type: 'decimal', precision: 20, scale: 6, nullable: true })
  maxValue: number;

  @Column({ name: 'avg_value', type: 'decimal', precision: 20, scale: 6, nullable: true })
  avgValue: number;

  @Column({ name: 'sum_value', type: 'decimal', precision: 20, scale: 6, nullable: true })
  sumValue: number;

  @Column({ name: 'stddev_value', type: 'decimal', precision: 20, scale: 6, nullable: true })
  stddevValue: number;

  @Column({ name: 'percentile_25', type: 'decimal', precision: 20, scale: 6, nullable: true })
  percentile25: number;

  @Column({ name: 'percentile_50', type: 'decimal', precision: 20, scale: 6, nullable: true })
  percentile50: number;

  @Column({ name: 'percentile_75', type: 'decimal', precision: 20, scale: 6, nullable: true })
  percentile75: number;

  @Column({ name: 'percentile_95', type: 'decimal', precision: 20, scale: 6, nullable: true })
  percentile95: number;

  @Column({ name: 'percentile_99', type: 'decimal', precision: 20, scale: 6, nullable: true })
  percentile99: number;

  @Column({ name: 'first_value', type: 'decimal', precision: 20, scale: 6, nullable: true })
  firstValue: number;

  @Column({ name: 'last_value', type: 'decimal', precision: 20, scale: 6, nullable: true })
  lastValue: number;

  @Column({ name: 'quality_good_count', type: 'bigint', default: 0 })
  qualityGoodCount: number;

  @Column({ name: 'quality_uncertain_count', type: 'bigint', default: 0 })
  qualityUncertainCount: number;

  @Column({ name: 'quality_bad_count', type: 'bigint', default: 0 })
  qualityBadCount: number;

  @Column({ name: 'quality_missing_count', type: 'bigint', default: 0 })
  qualityMissingCount: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
