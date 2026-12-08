import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { StreamEntity } from './stream.entity';
import { StreamWindowEntity } from './stream-window.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum AggregationType {
  COUNT = 'count',
  SUM = 'sum',
  AVG = 'avg',
  MIN = 'min',
  MAX = 'max',
  COUNT_DISTINCT = 'count_distinct',
  SUM_DISTINCT = 'sum_distinct',
  PERCENTILE = 'percentile',
  QUANTILE = 'quantile',
  STDDEV = 'stddev',
  VARIANCE = 'variance',
  FIRST = 'first',
  LAST = 'last',
  TOP_K = 'top_k',
  BOTTOM_K = 'bottom_k',
  HISTOGRAM = 'histogram',
  HYPERLOGLOG = 'hyperloglog',
  BLOOM_FILTER = 'bloom_filter',
  CUSTOM = 'custom',
}

export enum AggregationStatus {
  INITIALIZING = 'initializing',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  RESET = 'reset',
}

@Entity('realtime_stream_aggregations')
@Index(['streamId', 'status'])
@Index(['streamId', 'aggregationType'])
@Index(['windowId', 'status'])
@Index(['organizationId', 'status'])
export class StreamAggregationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  streamId: string;

  @ManyToOne(() => StreamEntity, stream => stream.aggregations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'streamId' })
  stream: StreamEntity;

  @Column({ type: 'varchar', length: 50, nullable: true })
  windowId: string;

  @ManyToOne(() => StreamWindowEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'windowId' })
  window: StreamWindowEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({
    type: 'enum',
    enum: AggregationType,
    default: AggregationType.COUNT,
  })
  aggregationType: AggregationType;

  @Column({
    type: 'enum',
    enum: AggregationStatus,
    default: AggregationStatus.INITIALIZING,
  })
  @Index()
  status: AggregationStatus;

  @Column({ type: 'jsonb', nullable: true })
  keySelector: {
    fields: string[];
    expression: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  valueSelector: {
    field: string;
    expression: string;
    type: 'numeric' | 'string' | 'boolean' | 'timestamp';
  };

  @Column({ type: 'jsonb', nullable: true })
  parameters: {
    // For percentile/quantile
    percentile?: number;
    // For top_k/bottom_k
    k?: number;
    // For histogram
    buckets?: number[];
    bucketCount?: number;
    minValue?: number;
    maxValue?: number;
    // For hyperloglog
    precision?: number;
    // For bloom filter
    expectedInsertions?: number;
    falsePositiveRate?: number;
    // For custom
    customConfig?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  filter: {
    expression: string;
    language: 'sql' | 'javascript' | 'cel';
  };

  @Column({ type: 'jsonb', nullable: true })
  groupBy: {
    fields: string[];
    timeBucket?: {
      duration: string;
      timezone: string;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  state: {
    value: any;
    count: number;
    sum: number;
    min: any;
    max: any;
    distinctSet: any[];
    sketches: Record<string, any>;
    customState: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  output: {
    currentValue: any;
    previousValue: any;
    change: number;
    changePercent: number;
    trend: 'increasing' | 'decreasing' | 'stable' | 'volatile';
    lastUpdated: Date;
    history: Array<{
      timestamp: Date;
      value: any;
      count: number;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    eventsProcessed: number;
    eventsFiltered: number;
    updatesCount: number;
    resetsCount: number;
    avgProcessingTimeMs: number;
    stateSizeBytes: number;
    memoryUsageBytes: number;
  };

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastResetAt: Date;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}