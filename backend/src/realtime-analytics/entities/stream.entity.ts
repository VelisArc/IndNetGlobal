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
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export enum StreamStatus {
  CREATED = 'created',
  STARTING = 'starting',
  RUNNING = 'running',
  PAUSED = 'paused',
  STOPPED = 'stopped',
  ERROR = 'error',
  COMPLETED = 'completed',
}

export enum StreamType {
  KAFKA = 'kafka',
  PULSAR = 'pulsar',
  REDIS = 'redis',
  HTTP = 'http',
  WEBSOCKET = 'websocket',
  DATABASE = 'database',
  FILE = 'file',
  CUSTOM = 'custom',
}

export enum ProcessingMode {
  AT_LEAST_ONCE = 'at_least_once',
  EXACTLY_ONCE = 'exactly_once',
  AT_MOST_ONCE = 'at_most_once',
}

@Entity('realtime_streams')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'streamType'])
export class StreamEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 20 })
  streamType: StreamType;

  @Column({ type: 'varchar', length: 20, default: 'created' })
  status: StreamStatus;

  @Column({ type: 'varchar', length: 20, default: 'at_least_once' })
  processingMode: ProcessingMode;

  @Column({ type: 'simple-json', nullable: true })
  sourceConfig: StreamSourceConfig;

  @Column({ type: 'simple-json', nullable: true })
  sinkConfig: StreamSinkConfig;

  @Column({ type: 'simple-json', nullable: true })
  processingConfig: StreamProcessingConfig;

  @Column({ type: 'simple-json', nullable: true })
  schema: StreamSchema;

  @Column({ type: 'int', default: 1 })
  parallelism: number;

  @Column({ type: 'int', default: 1000 })
  bufferSize: number;

  @Column({ type: 'int', default: 5000 })
  checkpointIntervalMs: number;

  @Column({ type: 'simple-json', nullable: true })
  metrics: StreamMetrics;

  @Column({ type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  startedAt: Date;

  @Column({ type: Date, nullable: true })
  stoppedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;
}

export interface StreamSourceConfig {
  type: StreamType;
  connectionString?: string;
  topic?: string;
  consumerGroup?: string;
  partitions?: number;
  offsetReset?: 'earliest' | 'latest' | 'none';
  credentials?: Record<string, string>;
  options?: Record<string, any>;
}

export interface StreamSinkConfig {
  type: StreamType;
  connectionString?: string;
  topic?: string;
  table?: string;
  batchSize?: number;
  flushIntervalMs?: number;
  credentials?: Record<string, string>;
  options?: Record<string, any>;
}

export interface StreamProcessingConfig {
  watermarkStrategy?: WatermarkStrategy;
  windowConfig?: WindowConfig;
  stateBackend?: 'memory' | 'rocksdb' | 'custom';
  checkpointing?: CheckpointConfig;
  restartStrategy?: RestartStrategy;
  customOperators?: CustomOperator[];
}

export interface WatermarkStrategy {
  type: 'periodic' | 'punctuated' | 'none';
  intervalMs?: number;
  allowedLatenessMs?: number;
  idleTimeoutMs?: number;
}

export interface WindowConfig {
  type: 'tumbling' | 'sliding' | 'session' | 'global';
  sizeMs?: number;
  slideMs?: number;
  gapMs?: number;
  allowedLatenessMs?: number;
}

export interface CheckpointConfig {
  enabled: boolean;
  intervalMs: number;
  timeoutMs: number;
  minPauseMs: number;
  maxConcurrentCheckpoints: number;
  externalizedCheckpointCleanup: 'retain' | 'delete_on_cancellation';
}

export interface RestartStrategy {
  type: 'fixed_delay' | 'failure_rate' | 'exponential_backoff' | 'none';
  attempts?: number;
  delayMs?: number;
  maxDelayMs?: number;
  backoffMultiplier?: number;
  failureRateThreshold?: number;
  failureRateWindowMs?: number;
  failureRateMinInstances?: number;
}

export interface CustomOperator {
  name: string;
  type: 'map' | 'filter' | 'flatmap' | 'keyby' | 'window' | 'aggregate' | 'join' | 'custom';
  config: Record<string, any>;
  position: number;
}

export interface StreamSchema {
  fields: SchemaField[];
  primaryKey?: string[];
  partitionKey?: string;
  eventTimeField?: string;
  watermarkField?: string;
}

export interface SchemaField {
  name: string;
  type: 'string' | 'int' | 'long' | 'float' | 'double' | 'boolean' | 'timestamp' | 'json' | 'bytes';
  nullable: boolean;
  description?: string;
}

export interface StreamMetrics {
  recordsIn: number;
  recordsOut: number;
  recordsLate: number;
  recordsDropped: number;
  processingLatencyMs: number;
  endToEndLatencyMs: number;
  throughputPerSecond: number;
  backpressureRatio: number;
  checkpointDurationMs: number;
  lastCheckpointAt: Date | null;
  errorRate: number;
  lastError?: string;
  lastErrorAt?: Date;
}