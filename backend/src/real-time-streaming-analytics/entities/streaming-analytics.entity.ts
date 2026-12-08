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

export enum StreamType {
  KAFKA = 'kafka',
  PULSAR = 'pulsar',
  KINESIS = 'kinesis',
  EVENT_HUBS = 'event_hubs',
  REDIS_STREAMS = 'redis_streams',
  NATS = 'nats',
  CUSTOM = 'custom',
}

export enum StreamStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEGRADED = 'degraded',
  MAINTENANCE = 'maintenance',
}

export enum ProcessingMode {
  EXACTLY_ONCE = 'exactly_once',
  AT_LEAST_ONCE = 'at_least_once',
  AT_MOST_ONCE = 'at_most_once',
}

export enum WindowType {
  TUMBLING = 'tumbling',
  HOPPING = 'hopping',
  SESSION = 'session',
  SLIDING = 'sliding',
  GLOBAL = 'global',
}

export enum AggregationType {
  COUNT = 'count',
  SUM = 'sum',
  AVG = 'avg',
  MIN = 'min',
  MAX = 'max',
  DISTINCT_COUNT = 'distinct_count',
  PERCENTILE = 'percentile',
  STDDEV = 'stddev',
  VARIANCE = 'variance',
  FIRST = 'first',
  LAST = 'last',
  COLLECT = 'collect',
}

export enum AlertStatus {
  FIRING = 'firing',
  RESOLVED = 'resolved',
  ACKNOWLEDGED = 'acknowledged',
  SUPPRESSED = 'suppressed',
}

@Entity('rtsa_streams')
@Index(['name'], { unique: true })
@Index(['type', 'status'])
export class StreamEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: StreamType,
  })
  type: StreamType;

  @Column({
    type: 'enum',
    enum: StreamStatus,
    default: StreamStatus.ACTIVE,
  })
  status: StreamStatus;

  @Column({ type: 'jsonb' })
  connection: {
    bootstrapServers?: string;
    serviceUrl?: string;
    accessKey?: string;
    secretKey?: string;
    region?: string;
    clusterId?: string;
    topics?: string[];
    consumerGroup?: string;
    ssl?: boolean;
    sasl?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  schema: {
    format: 'avro' | 'protobuf' | 'json' | 'csv' | 'parquet';
    schemaRegistryUrl?: string;
    schemaId?: string;
    fields: Array<{
      name: string;
      type: string;
      nullable: boolean;
      metadata?: Record<string, any>;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    partitions?: number;
    replicationFactor?: number;
    retentionMs?: number;
    retentionBytes?: number;
    compressionType?: 'none' | 'gzip' | 'snappy' | 'lz4' | 'zstd';
    cleanupPolicy?: 'delete' | 'compact';
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    team?: string;
    tags?: string[];
    environment?: string;
    businessContext?: string;
    complianceLabels?: string[];
    documentationUrl?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    messagesPerSecond?: number;
    bytesPerSecond?: number;
    lag?: number;
    consumerCount?: number;
    producerCount?: number;
    errorRate?: number;
    lastMessageAt?: Date;
  };

  @Column({ nullable: true })
  lastHealthCheckAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @OneToMany(() => StreamProcessorEntity, (processor) => processor.stream)
  processors: StreamProcessorEntity[];

  @OneToMany(() => StreamAlertEntity, (alert) => alert.stream)
  alerts: StreamAlertEntity[];
}

@Entity('rtsa_stream_processors')
@Index(['streamId', 'name'], { unique: true })
@Index(['streamId', 'status'])
export class StreamProcessorEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'streamId' })
  streamId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ProcessingMode,
    default: ProcessingMode.AT_LEAST_ONCE,
  })
  processingMode: ProcessingMode;

  @Column({ type: 'jsonb' })
  logic: {
    type: 'sql' | 'flink_sql' | 'ksql' | 'python' | 'javascript' | 'custom';
    query: string;
    parameters?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  windows: Array<{
    name: string;
    type: WindowType;
    size: string; // e.g., '5m', '1h'
    advance?: string; // for hopping/sliding
    gracePeriod?: string; // for late data
  }>;

  @Column({ type: 'jsonb', nullable: true })
  aggregations: Array<{
    name: string;
    type: AggregationType;
    field: string;
    window?: string;
    filter?: string;
    percentile?: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  joins: Array<{
    name: string;
    targetStreamId: string;
    joinType: 'inner' | 'left' | 'right' | 'full';
    condition: string;
    window?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  sinks: Array<{
    type: 'stream' | 'database' | 'cache' | 'webhook' | 'file' | 'custom';
    config: Record<string, any>;
  }>;

  @Column({
    type: 'enum',
    enum: ['draft', 'running', 'paused', 'failed', 'completed'],
    default: 'draft',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    parallelism?: number;
    checkpointing?: {
      enabled: boolean;
      intervalMs: number;
      mode: 'exactly_once' | 'at_least_once';
      minPauseMs: number;
    };
    backpressure?: {
      enabled: boolean;
      strategy: 'buffer' | 'drop' | 'block';
      maxBufferSize?: number;
    };
    scaling?: {
      minParallelism: number;
      maxParallelism: number;
      cpuThreshold: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    team?: string;
    tags?: string[];
    version?: string;
    documentationUrl?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    recordsProcessed?: number;
    recordsPerSecond?: number;
    avgLatencyMs?: number;
    p99LatencyMs?: number;
    errorRate?: number;
    checkpointDurationMs?: number;
    lastCheckpointAt?: Date;
    uptimeSeconds?: number;
  };

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  stoppedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => StreamEntity, (stream) => stream.processors, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'streamId' })
  stream: StreamEntity;
}

@Entity('rtsa_stream_alerts')
@Index(['streamId', 'status'])
@Index(['streamId', 'severity'])
@Index(['firedAt'])
export class StreamAlertEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'streamId' })
  streamId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  condition: {
    metric: string;
    operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'anomaly';
    threshold: number;
    window: string;
    aggregation: AggregationType;
    groupBy?: string[];
  }

  @Column({
    type: 'enum',
    enum: ['info', 'warning', 'critical'],
    default: 'warning',
  })
  severity: string;

  @Column({
    type: 'enum',
    enum: AlertStatus,
    default: AlertStatus.FIRING,
  })
  status: AlertStatus;

  @Column({ type: 'jsonb', nullable: true })
  notifications: {
    channels: Array<'email' | 'slack' | 'pagerduty' | 'webhook' | 'sms'>;
    recipients: string[];
    template?: string;
    deduplicationWindow?: string;
  }

  @Column({ type: 'jsonb', nullable: true })
  firing: {
    value: number;
    threshold: number;
    labels: Record<string, string>;
    startedAt: Date;
  }

  @Column({ nullable: true })
  resolvedAt: Date;

  @Column({ nullable: true })
  acknowledgedAt: Date;

  @Column({ nullable: true })
  acknowledgedBy: string;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date

  @Column({ nullable: true })
  deletedAt: Date

  // Relations
  @ManyToOne(() => StreamEntity, (stream) => stream.alerts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'streamId' })
  stream: StreamEntity
}

@Entity('rtsa_materialized_views')
@Index(['name'], { unique: true })
@Index(['status'])
export class MaterializedViewEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string

  @Column({ length: 255 })
  name: string

  @Column({ type: 'text', nullable: true })
  description: string

  @Column({ type: 'jsonb' })
  query: {
    sourceStreams: string[]
    sql: string
    refreshInterval: string
  }

  @Column({ type: 'jsonb', nullable: true })
  schema: {
    fields: Array<{
      name: string
      type: string
      nullable: boolean
    }>
  }

  @Column({
    type: 'enum',
    enum: ['active', 'paused', 'failed', 'deprecated'],
    default: 'active',
  })
  status: string

  @Column({ type: 'jsonb', nullable: true })
  storage: {
    type: 'postgresql' | 'clickhouse' | 'druid' | 'pinot' | 'redis' | 'cassandra'
    connection: Record<string, any>
    tableName: string
    indexes: Array<{
      name: string
      columns: string[]
      unique: boolean
    }>
    partitioning?: {
      column: string
      strategy: 'time' | 'hash' | 'range'
    }
  }

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string
    team?: string
    tags?: string[]
    documentationUrl?: string
  }

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    rowCount?: number
    sizeBytes?: number
    lastRefreshAt?: Date
    refreshDurationMs?: number
    queryLatencyP99Ms?: number
  }

  @CreateDateColumn()
  createdAt: Date

  @UpdateDateColumn()
  updatedAt: Date

  @Column({ nullable: true })
  deletedAt: Date
}

@Entity('rtsa_streaming_jobs')
@Index(['name'], { unique: true })
@Index(['status'])
export class StreamingJobEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string

  @Column({ length: 255 })
  name: string

  @Column({ type: 'text', nullable: true })
  description: string

  @Column({
    type: 'enum',
    enum: ['flink', 'spark_streaming', 'ksql', 'flink_sql', 'custom'],
  })
  engine: string

  @Column({ type: 'jsonb' })
  jobGraph: {
    vertices: Array<{
      id: string
      type: 'source' | 'transform' | 'sink' | 'join' | 'window' | 'aggregation'
      config: Record<string, any>
    }>
    edges: Array<{
      source: string
      target: string
    }>
  }

  @Column({
    type: 'enum',
    enum: ['draft', 'running', 'paused', 'failed', 'cancelled', 'completed'],
    default: 'draft',
  })
  status: string

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    parallelism?: number
    checkpointing?: Record<string, any>
    restartPolicy?: {
      maxAttempts: number
      delayMs: number
    }
    savepoints?: {
      enabled: boolean
      path: string
      intervalMs: number
    }
  }

  @Column({ nullable: true })
  startedAt: Date

  @Column({ nullable: true })
  stoppedAt: Date

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    recordsProcessed?: number
    throughput?: number
    latency?: Record<string, number>
    checkpoints?: number
    restarts?: number
  }

  @CreateDateColumn()
  createdAt: Date

  @UpdateDateColumn()
  updatedAt: Date

  @Column({ nullable: true })
  deletedAt: Date
}
