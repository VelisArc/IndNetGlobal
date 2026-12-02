import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { AnalyticsPlatform } from './analytics-platform.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AnalyticsMetricValue } from './analytics-metric-value.entity';

export enum MetricType {
  COUNTER = 'counter',
  GAUGE = 'gauge',
  HISTOGRAM = 'histogram',
  SUMMARY = 'summary',
  RATE = 'rate',
  RATIO = 'ratio',
  PERCENTAGE = 'percentage',
  CURRENCY = 'currency',
  DURATION = 'duration',
  SIZE = 'size',
  CUSTOM = 'custom',
}

export enum MetricAggregation {
  SUM = 'sum',
  AVG = 'avg',
  MIN = 'min',
  MAX = 'max',
  COUNT = 'count',
  COUNT_DISTINCT = 'count_distinct',
  MEDIAN = 'median',
  PERCENTILE_50 = 'percentile_50',
  PERCENTILE_75 = 'percentile_75',
  PERCENTILE_90 = 'percentile_90',
  PERCENTILE_95 = 'percentile_95',
  PERCENTILE_99 = 'percentile_99',
  STDDEV = 'stddev',
  VARIANCE = 'variance',
  FIRST = 'first',
  LAST = 'last',
  LATEST = 'latest',
}

export enum MetricStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

@Entity('analytics_metrics')
@Index(['platformId', 'status'])
@Index(['organizationId', 'type'])
@Index(['key'], { unique: true })
export class AnalyticsMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  platformId: string;

  @ManyToOne(() => AnalyticsPlatform, (p) => p.metrics, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'platform_id' })
  platform: AnalyticsPlatform;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 100, unique: true })
  key: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: MetricType,
    default: MetricType.GAUGE,
  })
  type: MetricType;

  @Column({
    type: 'simple-enum',
    enum: MetricAggregation,
    default: MetricAggregation.AVG,
  })
  defaultAggregation: MetricAggregation;

  @Column({
    type: 'simple-enum',
    enum: MetricStatus,
    default: MetricStatus.ACTIVE,
  })
  status: MetricStatus;

  @Column({ type: 'simple-json', default: '{}' })
  definition: {
    query: {
      type: 'sql' | 'nosql' | 'api' | 'function' | 'derived';
      source: string;
      statement: string;
      parameters: Record<string, unknown>;
    };
    dimensions: Array<{
      name: string;
      type: string;
      description: string;
      cardinality: 'low' | 'medium' | 'high';
    }>;
    measures: Array<{
      name: string;
      type: string;
      aggregation: MetricAggregation;
      format: string;
      description: string;
    }>;
    filters: Array<{
      name: string;
      type: string;
      defaultValue: unknown;
      required: boolean;
    }>;
    timeDimension: {
      column: string;
      grain: 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';
      timezone: string;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  formatting: {
    unit: string;
    currency: string | null;
    precision: number;
    prefix: string;
    suffix: string;
    negativeFormat: 'minus' | 'parentheses' | 'accounting';
    thousandsSeparator: string;
    decimalSeparator: string;
    abbreviation: 'none' | 'k' | 'm' | 'b' | 't' | 'auto';
    colorScheme: 'default' | 'green_positive' | 'red_positive' | 'custom';
    customColors: { positive: string; negative: string; neutral: string };
  };

  @Column({ type: 'simple-json', default: '{}' })
  thresholds: {
    enabled: boolean;
    levels: Array<{
      name: string;
      operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'between' | 'outside';
      value: number | [number, number];
      color: string;
      label: string;
      severity: 'info' | 'warning' | 'critical';
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  targets: {
    enabled: boolean;
    targetValue: number | null;
    targetType: 'absolute' | 'percentage_change' | 'growth_rate';
    baselineValue: number | null;
    baselinePeriod: string | null;
    direction: 'increase' | 'decrease' | 'maintain';
  };

  @Column({ type: 'simple-json', default: '{}' })
  computation: {
    schedule: string; // cron expression
    lookbackWindow: string; // e.g., '7d', '30d', '1y'
    fillGaps: boolean;
    fillMethod: 'zero' | 'previous' | 'interpolate' | 'none';
    timezone: string;
    parallelism: number;
    timeoutMs: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    category: string;
    subcategory: string;
    tags: string[];
    owner: string | null;
    documentation: string | null;
    relatedMetrics: string[];
    businessContext: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    dashboardCount: number;
    reportCount: number;
    alertCount: number;
    queryCount: number;
    lastQueriedAt: string | null;
    popularityScore: number;
  };

  @OneToMany(() => AnalyticsMetricValue, (value) => value.metric)
  values: AnalyticsMetricValue[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}