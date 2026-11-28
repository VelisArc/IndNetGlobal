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
import { Organization } from '../../iam/entities/organization.entity';
import { ApiProduct } from './api-product.entity';

export enum ApiAnalyticsPeriod {
  REALTIME = 'realtime',
  MINUTE = 'minute',
  HOUR = 'hour',
  DAY = 'day',
  WEEK = 'week',
  MONTH = 'month',
  QUARTER = 'quarter',
  YEAR = 'year',
}

export enum ApiAnalyticsMetricType {
  // Traffic metrics
  REQUESTS = 'requests',
  BANDWIDTH_IN = 'bandwidth_in',
  BANDWIDTH_OUT = 'bandwidth_out',
  UNIQUE_CLIENTS = 'unique_clients',
  UNIQUE_ENDPOINTS = 'unique_endpoints',

  // Performance metrics
  AVG_RESPONSE_TIME = 'avg_response_time',
  P50_RESPONSE_TIME = 'p50_response_time',
  P95_RESPONSE_TIME = 'p95_response_time',
  P99_RESPONSE_TIME = 'p99_response_time',
  THROUGHPUT = 'throughput',

  // Error metrics
  ERRORS = 'errors',
  ERROR_RATE = 'error_rate',
  CLIENT_ERRORS = 'client_errors',
  SERVER_ERRORS = 'server_errors',
  TIMEOUTS = 'timeouts',
  RATE_LIMITED = 'rate_limited',

  // Availability metrics
  UPTIME = 'uptime',
  DOWNTIME = 'downtime',
  AVAILABILITY = 'availability',

  // Latency metrics
  LATENCY_P50 = 'latency_p50',
  LATENCY_P95 = 'latency_p95',
  LATENCY_P99 = 'latency_p99',

  // Business metrics
  REVENUE = 'revenue',
  ACTIVE_SUBSCRIPTIONS = 'active_subscriptions',
  NEW_SUBSCRIPTIONS = 'new_subscriptions',
  CHURNED_SUBSCRIPTIONS = 'churned_subscriptions',
  API_KEYS_CREATED = 'api_keys_created',
  API_KEYS_REVOKED = 'api_keys_revoked',

  // Custom
  CUSTOM = 'custom',
}

@Entity('api_analytics')
@Index(['organization_id', 'api_product_id'])
@Index(['organization_id', 'period_type', 'period_start'])
@Index(['metric_type', 'period_type', 'period_start'])
export class ApiAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ nullable: true })
  api_product_id: string;

  @ManyToOne(() => ApiProduct, { nullable: true })
  @JoinColumn({ name: 'api_product_id' })
  api_product: ApiProduct;

  @Column({
    type: 'enum',
    enum: ApiAnalyticsPeriod,
  })
  period_type: ApiAnalyticsPeriod;

  @Column()
  period_start: Date;

  @Column()
  period_end: Date;

  @Column({
    type: 'enum',
    enum: ApiAnalyticsMetricType,
  })
  metric_type: ApiAnalyticsMetricType;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  value: number;

  @Column({ type: 'decimal', precision: 20, scale: 6, nullable: true })
  previous_value: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  change_percentage: number;

  @Column('simple-json', { nullable: true })
  dimensions: Record<string, string>; // Breakdown dimensions (e.g., endpoint, method, region, client_type)

  @Column('simple-json', { nullable: true })
  breakdown: Record<string, number>; // Detailed breakdown

  @Column('simple-json', { nullable: true })
  percentiles: Record<string, number>;

  @Column('simple-json', { nullable: true })
  histogram: Array<{ bucket: string; count: number }>;

  @Column('simple-json', { nullable: true })
  trend: Array<{ timestamp: Date; value: number }>;

  @Column('simple-json', { nullable: true })
  anomalies: Array<{
    timestamp: Date;
    value: number;
    expected_value: number;
    deviation: number;
    severity: 'low' | 'medium' | 'high' | 'critical';
  }>;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  calculated_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}