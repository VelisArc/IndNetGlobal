import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { AnalyticsMetric } from './analytics-metric.entity';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('analytics_metric_values')
@Index(['metricId', 'timestamp'])
@Index(['organizationId', 'timestamp'])
@Index(['metricId', 'dimensions'], { unique: true })
export class AnalyticsMetricValue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  metricId: string;

  @ManyToOne(() => AnalyticsMetric, (m) => m.values, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'metric_id' })
  metric: AnalyticsMetric;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: Date })
  timestamp: Date;

  @Column({ type: 'simple-json', default: '{}' })
  dimensions: Record<string, string>;

  @Column({ type: 'decimal', precision: 38, scale: 10 })
  value: number;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    sampleSize: number;
    minValue: number | null;
    maxValue: number | null;
    stdDev: number | null;
    percentiles: Record<string, number>;
    dataQuality: 'complete' | 'partial' | 'estimated' | 'missing';
    source: string;
    computationTimeMs: number;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}