import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { StreamEventEntity } from './stream-event.entity';
import { StreamWindowEntity } from './stream-window.entity';
import { StreamAggregationEntity } from './stream-aggregation.entity';
import { StreamAlertEntity } from './stream-alert.entity';
import { StreamPatternEntity } from './stream-pattern.entity';
import { StreamProjectionEntity } from './stream-projection.entity';
import { StreamCheckpointEntity } from './stream-checkpoint.entity';

export enum StreamStatus {
  DRAFT = 'draft',
  INITIALIZING = 'initializing',
  RUNNING = 'running',
  PAUSED = 'paused',
  STOPPING = 'stopping',
  STOPPED = 'stopped',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export enum StreamType {
  EVENT_STREAM = 'event_stream',
  TIME_SERIES = 'time_series',
  LOG_STREAM = 'log_stream',
  METRIC_STREAM = 'metric_stream',
  TRANSACTION_STREAM = 'transaction_stream',
  SENSOR_STREAM = 'sensor_stream',
  CLICK_STREAM = 'click_stream',
  AUDIT_STREAM = 'audit_stream',
  CUSTOM = 'custom',
}

export enum ProcessingMode {
  AT_LEAST_ONCE = 'at_least_once',
  EXACTLY_ONCE = 'exactly_once',
  AT_MOST_ONCE = 'at_most_once',
  BEST_EFFORT = 'best_effort',
}

@Entity('realtime_streams')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'createdAt'])
export class StreamEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50, nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column({
    type: 'enum',
    enum: StreamType,
    default: StreamType.EVENT_STREAM,
  })
  streamType: StreamType;

  @Column({
    type: 'enum',
    enum: StreamStatus,
    default: StreamStatus.DRAFT,
  })
  @Index()
  status: StreamStatus;

  @Column({
    type: 'enum',
    enum: ProcessingMode,
    default: ProcessingMode.AT_LEAST_ONCE,
  })
  processingMode: ProcessingMode;

  @Column({ type: 'jsonb', nullable: true })
  source: {
    type: 'kafka' | 'pulsar' | 'redis' | 'rabbitmq' | 'http' | 'websocket' | 'database' | 'custom';
    connectionString: string;
    topic?: string;
    partition?: number;
    consumerGroup?: string;
    offsetStrategy: 'earliest' | 'latest' | 'timestamp';
    timestamp?: Date;
    authentication: {
      type: 'none' | 'sasl' | 'oauth' | 'certificate' | 'api_key';
      credentials: Record<string, string>;
    };
    schemaRegistry?: {
      url: string;
      subject: string;
      version: 'latest' | number;
    };
    customConfig?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  schema: {
    format: 'avro' | 'protobuf' | 'json' | 'csv' | 'parquet' | 'custom';
    schemaDefinition: Record<string, any>;
    validation: 'strict' | 'lenient' | 'none';
    evolution: 'backward' | 'forward' | 'full' | 'none';
  };

  @Column({ type: 'jsonb', nullable: true })
  processing: {
    parallelism: number;
    bufferSize: number;
    flushIntervalMs: number;
    maxBatchSize: number;
    watermarkStrategy: 'periodic' | 'punctuated' | 'none';
    watermarkIntervalMs: number;
    allowedLatenessMs: number;
    lateDataOutputTag: string;
    sideOutputs: string[];
    stateBackend: 'memory' | 'rocksdb' | 'custom';
    checkpointing: {
      enabled: boolean;
      intervalMs: number;
      mode: 'exactly_once' | 'at_least_once';
      timeoutMs: number;
      minPauseMs: number;
      maxConcurrentCheckpoints: number;
      externalizedCheckpointCleanup: 'retain' | 'delete_on_cancellation';
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  sinks: Array<{
    id: string;
    name: string;
    type: 'kafka' | 'pulsar' | 'redis' | 'rabbitmq' | 'http' | 'websocket' | 'database' | 'file' | 'custom';
    connectionString: string;
    topic?: string;
    format: 'json' | 'avro' | 'protobuf' | 'csv' | 'parquet';
    partitioning: 'key' | 'round_robin' | 'custom';
    partitionKey?: string;
    authentication: Record<string, string>;
    enabled: boolean;
    filter?: string;
    transform?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  transformations: Array<{
    id: string;
    name: string;
    type: 'map' | 'filter' | 'flatmap' | 'aggregate' | 'join' | 'window' | 'enrich' | 'deduplicate' | 'custom';
    code?: string;
    config?: Record<string, any>;
    inputStreams: string[];
    outputStream: string;
    enabled: boolean;
    order: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  enrichments: Array<{
    id: string;
    name: string;
    source: 'database' | 'api' | 'cache' | 'file' | 'custom';
    connectionString: string;
    lookupKey: string;
    joinType: 'left' | 'inner' | 'right' | 'full';
    cacheConfig: {
      enabled: boolean;
      ttlMs: number;
      maxSize: number;
      refreshIntervalMs: number;
    };
    fields: string[];
    fallbackValue: Record<string, any>;
    enabled?: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    eventsReceived: number;
    eventsProcessed: number;
    eventsFailed: number;
    eventsDropped: number;
    throughputPerSecond: number;
    avgLatencyMs: number;
    p50LatencyMs: number;
    p95LatencyMs: number;
    p99LatencyMs: number;
    backpressureCount: number;
    checkpointCount: number;
    lastCheckpointAt: Date | null;
    lastEventAt: Date | null;
    uptimePercent: number;
    errorRate: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  resourceUsage: {
    cpuCores: number;
    memoryMB: number;
    networkMbps: number;
    diskGB: number;
    peakCpuPercent: number;
    peakMemoryMB: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  scaling: {
    enabled: boolean;
    minParallelism: number;
    maxParallelism: number;
    scaleUpThreshold: number;
    scaleDownThreshold: number;
    scaleUpCooldownMs: number;
    scaleDownCooldownMs: number;
    metrics: string[];
  };

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  stoppedAt: Date;

  @Column({ type: 'text', nullable: true })
  failureReason: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'int', default: 1 })
  version: number

  @Column({ type: 'boolean', default: false })
  isTemplate: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  templateId: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  // Relations
  @OneToMany(() => StreamEventEntity, event => event.stream)
  events: StreamEventEntity[];

  @OneToMany(() => StreamWindowEntity, window => window.stream)
  windows: StreamWindowEntity[];

  @OneToMany(() => StreamAggregationEntity, aggregation => aggregation.stream)
  aggregations: StreamAggregationEntity[];

  @OneToMany(() => StreamAlertEntity, alert => alert.stream)
  alerts: StreamAlertEntity[];

  @OneToMany(() => StreamPatternEntity, pattern => pattern.stream)
  patterns: StreamPatternEntity[];

  @OneToMany(() => StreamProjectionEntity, projection => projection.stream)
  projections: StreamProjectionEntity[];

  @OneToMany(() => StreamCheckpointEntity, checkpoint => checkpoint.stream)
  checkpoints: StreamCheckpointEntity[];
}