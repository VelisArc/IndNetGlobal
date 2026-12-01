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
import { ProcessModel } from './process-model.entity';
import { ProcessVariant } from './process-variant.entity';

export enum MetricType {
  TIME = 'time',
  COST = 'cost',
  QUALITY = 'quality',
  RESOURCE = 'resource',
  COMPLIANCE = 'compliance',
  CUSTOM = 'custom',
}

export enum MetricAggregation {
  SUM = 'sum',
  AVG = 'avg',
  MIN = 'min',
  MAX = 'max',
  COUNT = 'count',
  MEDIAN = 'median',
  PERCENTILE = 'percentile',
  STDDEV = 'stddev',
}

export enum MetricGranularity {
  INSTANCE = 'instance',
  ACTIVITY = 'activity',
  VARIANT = 'variant',
  RESOURCE = 'resource',
  ROLE = 'role',
  DEPARTMENT = 'department',
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
}

@Entity('process_metrics')
@Index(['organizationId', 'processModelId'])
@Index(['organizationId', 'metricType'])
@Index(['organizationId', 'granularity'])
@Index(['organizationId', 'timestamp'])
export class ProcessMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'uuid' })
  processModelId: string;

  @ManyToOne(() => ProcessModel)
  @JoinColumn({ name: 'process_model_id' })
  processModel: ProcessModel;

  @Column({ type: 'uuid', nullable: true })
  variantId: string;

  @ManyToOne(() => ProcessVariant)
  @JoinColumn({ name: 'variant_id' })
  variant: ProcessVariant;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 30 })
  metricType: MetricType;

  @Column({ type: 'varchar', length: 30 })
  granularity: MetricGranularity;

  @Column({ type: 'varchar', length: 20 })
  aggregation: MetricAggregation;

  @Column({ type: 'float' })
  value: number;

  @Column({ type: 'float', nullable: true })
  targetValue: number;

  @Column({ type: 'float', nullable: true })
  thresholdMin: number;

  @Column({ type: 'float', nullable: true })
  thresholdMax: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  dimension: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  dimensionValue: string;

  @Column({ type: Date })
  timestamp: Date;

  @Column({ type: 'simple-json', nullable: true })
  breakdown: MetricBreakdown[];

  @Column({ type: 'simple-json', nullable: true })
  trend: MetricTrend;

  @Column({ type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

export interface MetricBreakdown {
  dimension: string;
  value: string;
  metricValue: number;
  percentage: number;
  count: number;
}

export interface MetricTrend {
  direction: 'increasing' | 'decreasing' | 'stable' | 'volatile';
  slope: number;
  rSquared: number;
  forecast: ForecastPoint[];
  seasonality?: SeasonalityInfo;
}

export interface ForecastPoint {
  timestamp: Date;
  predictedValue: number;
  lowerBound: number;
  upperBound: number;
}

export interface SeasonalityInfo {
  period: 'hourly' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  strength: number;
  peaks: number[];
}