import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export enum MetricDataType {
  COUNTER = 'counter',
  GAUGE = 'gauge',
  HISTOGRAM = 'histogram',
  SUMMARY = 'summary',
  TIMER = 'timer',
  SET = 'set',
}

export enum AggregationType {
  NONE = 'none',
  SUM = 'sum',
  AVG = 'avg',
  MIN = 'min',
  MAX = 'max',
  COUNT = 'count',
  RATE = 'rate',
  PERCENTILE = 'percentile',
  STDDEV = 'stddev',
  DISTINCT = 'distinct',
}

export enum MetricStatus {
  ACTIVE = 'active',
  STALE = 'stale',
  ARCHIVED = 'archived',
}

@Entity('realtime_metrics')
@Index(['organizationId', 'name'])
@Index(['organizationId', 'metricType'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'timestamp'])
@Index(['organizationId', 'name', 'timestamp'])
export class RealtimeMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 30 })
  metricType: MetricDataType;

  @Column({ type: 'varchar', length: 20, default: 'none' })
  aggregation: AggregationType;

  @Column({ type: 'float' })
  value: number;

  @Column({ type: 'simple-json', nullable: true })
  labels: Record<string, string>;

  @Column({ type: 'simple-json', nullable: true })
  dimensions: Record<string, any>;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: MetricStatus;

  @Column({ type: 'float', nullable: true })
  previousValue: number;

  @Column({ type: 'float', nullable: true })
  changeRate: number;

  @Column({ type: 'float', nullable: true })
  changePercent: number;

  @Column({ type: 'simple-json', nullable: true })
  histogramBuckets: HistogramBucket[];

  @Column({ type: 'simple-json', nullable: true })
  summaryQuantiles: SummaryQuantile[];

  @Column({ type: 'simple-json', nullable: true })
  metadata: MetricMetadata;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({ type: Date })
  timestamp: Date;

  @Column({ type: 'uuid', nullable: true })
  streamId: string;

  @Column({ type: 'uuid', nullable: true })
  patternId: string;
}

export interface HistogramBucket {
  upperBound: number;
  count: number;
}

export interface SummaryQuantile {
  quantile: number;
  value: number;
  error: number;
}

export interface MetricMetadata {
  source?: string;
  unit?: string;
  description?: string;
  alertThresholds?: AlertThreshold[];
  retentionMs?: number;
  sampleRate?: number;
}

export interface AlertThreshold {
  severity: 'info' | 'warning' | 'critical';
  condition: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq';
  value: number;
  durationMs?: number;
}