import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { EventStream } from './event-stream.entity';

export enum ProcessorType {
  FILTER = 'filter',
  TRANSFORM = 'transform',
  AGGREGATE = 'aggregate',
  JOIN = 'join',
  WINDOW = 'window',
  ENRICH = 'enrich',
  ROUTE = 'route',
  CUSTOM = 'custom',
}

export enum ProcessorStatus {
  RUNNING = 'running',
  PAUSED = 'paused',
  STOPPED = 'stopped',
  ERROR = 'error',
  STARTING = 'starting',
  STOPPING = 'stopping',
}

export enum WindowType {
  TUMBLING = 'tumbling',
  HOPPING = 'hopping',
  SESSION = 'session',
  SLIDING = 'sliding',
}

@Entity('stream_processors')
@Index(['streamId', 'status'])
@Index(['name', 'streamId'], { unique: true })
@Index(['processorType'])
export class StreamProcessor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  streamId: string;

  @ManyToOne(() => EventStream, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stream_id' })
  stream: EventStream;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ProcessorType,
  })
  processorType: ProcessorType;

  @Column({
    type: 'enum',
    enum: ProcessorStatus,
    default: ProcessorStatus.STOPPED,
  })
  status: ProcessorStatus;

  @Column({ type: 'jsonb' })
  config: {
    // Filter processor
    filterExpression?: string;
    filterLanguage?: 'SQL' | 'JAVASCRIPT' | 'JMESPATH';

    // Transform processor
    transformScript?: string;
    transformLanguage?: 'JAVASCRIPT' | 'TYPESCRIPT' | 'PYTHON';
    outputSchema?: string;

    // Aggregate processor
    aggregationFunctions?: Array<{
      name: string;
      function: 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX' | 'STDDEV' | 'PERCENTILE' | 'CUSTOM';
      field?: string;
      customCode?: string;
      outputField: string;
    }>;
    groupByFields?: string[];
    window?: {
      type: WindowType;
      sizeMs: number;
      advanceMs?: number;
      sessionGapMs?: number;
    };

    // Join processor
    joinConfig?: {
      leftStream: string;
      rightStream: string;
      joinType: 'INNER' | 'LEFT' | 'RIGHT' | 'FULL';
      joinCondition: string;
      windowMs: number;
    };

    // Enrich processor
    enrichConfig?: {
      lookupSource: 'CACHE' | 'DATABASE' | 'API' | 'STREAM';
      lookupKey: string;
      lookupFields: string[];
      cacheTtlMs?: number;
      fallbackValue?: any;
    };

    // Route processor
    routeRules?: Array<{
      condition: string;
      targetStream: string;
      targetTopic?: string;
    }>;

    // Custom processor
    customCode?: string;
    customDependencies?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  inputStreams: Array<{
    streamId: string;
    consumerGroup?: string;
    offsetReset?: 'earliest' | 'latest';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  outputStreams: Array<{
    streamId: string;
    partitionKey?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  scaling: {
    minInstances: number;
    maxInstances: number;
    targetCpuUtilization: number;
    targetMemoryUtilization: number;
    scaleUpCooldownMs: number;
    scaleDownCooldownMs: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  errorHandling: {
    maxRetries: number;
    retryDelayMs: number;
    deadLetterStream?: string;
    skipOnError: boolean;
    errorThresholdPercent: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  stateManagement: {
    enabled: boolean;
    backend: 'ROCKSDB' | 'MEMORY' | 'REDIS' | 'CASSANDRA';
    checkpointIntervalMs: number;
    retentionMs: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  monitoring: {
    metricsEnabled: boolean;
    logLevel: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
    alertOnError: boolean;
    alertOnLag: boolean;
    lagThresholdMs: number;
  };

  @Column({ type: 'bigint', default: 0 })
  processedEvents: number;

  @Column({ type: 'bigint', default: 0 })
  failedEvents: number;

  @Column({ type: 'bigint', default: 0 })
  currentLagMs: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  throughputPerSec: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avgLatencyMs: number;

  @Column({ type: 'timestamp', nullable: true })
  lastProcessedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  stoppedAt: Date;

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('processor_instances')
@Index(['processorId', 'status'])
@Index(['workerId'])
export class ProcessorInstance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  processorId: string;

  @ManyToOne(() => StreamProcessor, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'processor_id' })
  processor: StreamProcessor;

  @Column({ length: 100 })
  workerId: string;

  @Column({ type: 'int' })
  instanceIndex: number;

  @Column({ type: 'varchar', length: 20 })
  status: 'STARTING' | 'RUNNING' | 'STOPPING' | 'STOPPED' | 'ERROR';

  @Column({ type: 'jsonb', nullable: true })
  assignedPartitions: number[];

  @Column({ type: 'bigint', default: 0 })
  processedEvents: number;

  @Column({ type: 'bigint', default: 0 })
  failedEvents: number;

  @Column({ type: 'bigint', default: 0 })
  currentLagMs: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  cpuUsage: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  memoryUsage: number;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastHeartbeatAt: Date;

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @CreateDateColumn()
  createdAt: Date;
}