import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { DataProduct } from './data-product.entity';

export enum DataQualityMetricType {
  COMPLETENESS = 'completeness',
  ACCURACY = 'accuracy',
  FRESHNESS = 'freshness',
  CONSISTENCY = 'consistency',
  VALIDITY = 'validity',
  UNIQUENESS = 'uniqueness',
  LINEAGE_COVERAGE = 'lineage_coverage',
}

export enum DataQualityStatus {
  PASS = 'pass',
  WARN = 'warn',
  FAIL = 'fail',
}

export const QUALITY_METRIC_WEIGHTS: Record<DataQualityMetricType, number> = {
  [DataQualityMetricType.COMPLETENESS]: 0.2,
  [DataQualityMetricType.ACCURACY]: 0.25,
  [DataQualityMetricType.FRESHNESS]: 0.2,
  [DataQualityMetricType.CONSISTENCY]: 0.15,
  [DataQualityMetricType.VALIDITY]: 0.1,
  [DataQualityMetricType.UNIQUENESS]: 0.05,
  [DataQualityMetricType.LINEAGE_COVERAGE]: 0.05,
};

export const LOWER_IS_BETTER_METRICS: DataQualityMetricType[] = [
  DataQualityMetricType.FRESHNESS,
];

@Entity('data_quality_metrics')
@Index(['organizationId', 'productId'])
@Index(['organizationId', 'metricType'])
export class DataQualityMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  productId: string;

  @ManyToOne(() => DataProduct, (p) => p.qualityMetrics, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'productId' })
  product: DataProduct;

  @Column({ type: 'enum', enum: DataQualityMetricType })
  metricType: DataQualityMetricType;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  measuredValue: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  targetValue: number;

  @Column({ type: 'enum', enum: DataQualityStatus, default: DataQualityStatus.WARN })
  status: DataQualityStatus;

  @Column({ nullable: true })
  measuredAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
