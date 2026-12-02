import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum MetricType {
  ADOPTION = 'adoption',
  SENTIMENT = 'sentiment',
  SUPPORT = 'support',
  FINANCIAL = 'financial',
  ENGAGEMENT = 'engagement',
  USAGE = 'usage',
  NPS = 'nps',
  CSAT = 'csat',
  CES = 'ces',
}

export enum AggregationPeriod {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
}

@Entity({ name: 'chs_health_metric' })
@Index(['organization_id', 'customer_id', 'metric_type'])
@Index(['organization_id', 'period_start'])
@Index(['organization_id', 'recorded_at'])
export class HealthMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'uuid', name: 'customer_id' })
  customerId: string;

  @Column({ type: 'varchar', length: 200, name: 'customer_name', nullable: true })
  customerName: string | null;

  @Column({
    type: 'enum',
    enum: MetricType,
    name: 'metric_type',
  })
  metricType: MetricType;

  @Column({ type: 'varchar', length: 200, name: 'metric_name' })
  metricName: string;

  @Column({ type: 'float', name: 'value' })
  value: number;

  @Column({ type: 'varchar', length: 50, name: 'unit', nullable: true })
  unit: string | null;

  @Column({
    type: 'enum',
    enum: AggregationPeriod,
    name: 'aggregation_period',
  })
  aggregationPeriod: AggregationPeriod;

  @Column({ type: 'timestamp with time zone', name: 'period_start' })
  periodStart: Date;

  @Column({ type: 'timestamp with time zone', name: 'period_end' })
  periodEnd: Date;

  @Column({ type: 'jsonb', name: 'dimensions', default: '{}' })
  dimensions: Record<string, string>;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'timestamp with time zone', name: 'recorded_at' })
  recordedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
