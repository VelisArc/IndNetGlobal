import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { SearchIndex } from './search-index.entity';

export enum AnalyticsPeriod {
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
}

export enum AnalyticsMetricType {
  QUERIES = 'queries',
  RESULTS = 'results',
  CLICKS = 'clicks',
  CONVERSIONS = 'conversions',
  NO_RESULTS = 'no_results',
  ZERO_CLICK = 'zero_click',
  AVG_LATENCY = 'avg_latency',
  P50_LATENCY = 'p50_latency',
  P95_LATENCY = 'p95_latency',
  P99_LATENCY = 'p99_latency',
  ERROR_RATE = 'error_rate',
  CACHE_HIT_RATE = 'cache_hit_rate',
  UNIQUE_USERS = 'unique_users',
  UNIQUE_SESSIONS = 'unique_sessions',
  POPULAR_QUERIES = 'popular_queries',
  POPULAR_RESULTS = 'popular_results',
  FILTER_USAGE = 'filter_usage',
  FACET_USAGE = 'facet_usage',
  SORT_USAGE = 'sort_usage',
}

@Entity('search_analytics')
@Index(['organizationId', 'indexId', 'period', 'periodStart'], { unique: true })
@Index(['organizationId', 'period', 'periodStart'])
@Index(['organizationId', 'metricType'])
export class SearchAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  indexId: string;

  @ManyToOne(() => SearchIndex, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'index_id' })
  index: SearchIndex;

  @Column({
    type: 'enum',
    enum: AnalyticsPeriod,
    default: AnalyticsPeriod.DAILY,
  })
  period: AnalyticsPeriod;

  @Column()
  periodStart: Date;

  @Column()
  periodEnd: Date;

  @Column({
    type: 'enum',
    enum: AnalyticsMetricType,
  })
  metricType: AnalyticsMetricType;

  @Column({ type: 'decimal', precision: 20, scale: 4, default: 0 })
  value: number;

  @Column({ type: 'jsonb', nullable: true })
  dimensions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  breakdown: Record<string, any>;

  @Column({ type: 'bigint', default: 0 })
  sampleSize: number;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;
}