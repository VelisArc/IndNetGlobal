import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum LatencyMetricType {
  RTT = 'rtt',
  TCP_HANDSHAKE = 'tcp_handshake',
  TLS_HANDSHAKE = 'tls_handshake',
  DNS_LOOKUP = 'dns_lookup',
  HTTP_REQUEST = 'http_request',
  GRPC_CALL = 'grpc_call',
  DATABASE_QUERY = 'database_query',
  CACHE_OPERATION = 'cache_operation',
  MESSAGE_QUEUE = 'message_queue',
  FILE_TRANSFER = 'file_transfer',
  CUSTOM = 'custom',
}

export enum MetricAggregation {
  RAW = 'raw',
  MIN = 'min',
  MAX = 'max',
  AVG = 'avg',
  SUM = 'sum',
  COUNT = 'count',
  P50 = 'p50',
  P75 = 'p75',
  P90 = 'p90',
  P95 = 'p95',
  P99 = 'p99',
  P999 = 'p999',
  STDDEV = 'stddev',
}

@Entity('latency_metrics')
@Index(['sourceRegionId', 'targetRegionId', 'timestamp'])
@Index(['metricType', 'timestamp'])
@Index(['aggregation', 'timestamp'])
export class LatencyMetrics {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  sourceRegionId: string;

  @Column('uuid')
  targetRegionId: string;

  @Column({ type: 'enum', enum: LatencyMetricType })
  metricType: LatencyMetricType;

  @Column({ type: 'enum', enum: MetricAggregation, default: MetricAggregation.AVG })
  aggregation: MetricAggregation;

  @Column('decimal', { precision: 10, scale: 3 })
  valueMs: string;

  @Column('decimal', { precision: 10, scale: 3, nullable: true })
  minMs: string;

  @Column('decimal', { precision: 10, scale: 3, nullable: true })
  maxMs: string;

  @Column('decimal', { precision: 10, scale: 3, nullable: true })
  stddevMs: string;

  @Column('bigint', { default: 0 })
  sampleCount: string;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  percentile50: string;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  percentile75: string;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  percentile90: string;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  percentile95: string;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  percentile99: string;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  percentile999: string;

  @Column('timestamp')
  timestamp: Date;

  @Column('varchar', { length: 100, nullable: true })
  serviceName: string;

  @Column('varchar', { length: 100, nullable: true })
  endpoint: string;

  @Column('varchar', { length: 50, nullable: true })
  protocol: string;

  @Column('jsonb', { nullable: true })
  tags: Record<string, string>;

  @Column('jsonb', { nullable: true })
  histogram: HistogramBucket[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;
}

export interface HistogramBucket {
  lowerBound: number;
  upperBound: number;
  count: number;
}

export interface LatencyPercentiles {
  p50: number;
  p75: number;
  p90: number;
  p95: number;
  p99: number;
  p999: number;
}

export interface LatencySummary {
  sourceRegion: string;
  targetRegion: string;
  metricType: string;
  count: number;
  avgMs: number;
  minMs: number;
  maxMs: number;
  stddevMs: number;
  percentiles: LatencyPercentiles;
  period: { from: Date; to: Date };
}

export interface LatencyAlert {
  sourceRegionId: string;
  targetRegionId: string;
  metricType: string;
  thresholdMs: number;
  currentValueMs: number;
  severity: 'warning' | 'critical';
  triggeredAt: Date;
  acknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: Date;
}