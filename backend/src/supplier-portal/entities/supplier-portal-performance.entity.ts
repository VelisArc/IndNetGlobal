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
import { Organization } from '../../iam/entities/organization.entity';
import { Supplier } from '../../srm/entities/supplier.entity';

export enum PerformanceMetricType {
  ON_TIME_DELIVERY = 'on_time_delivery',
  ORDER_ACCURACY = 'order_accuracy',
  QUALITY_REJECTION_RATE = 'quality_rejection_rate',
  RESPONSE_TIME = 'response_time',
  FILL_RATE = 'fill_rate',
  LEAD_TIME_VARIANCE = 'lead_time_variance',
  PRICE_COMPETITIVENESS = 'price_competitiveness',
  INNOVATION_INDEX = 'innovation_index',
  SUSTAINABILITY_SCORE = 'sustainability_score',
  COMPLIANCE_SCORE = 'compliance_score',
  COMMUNICATION_SCORE = 'communication_score',
  ISSUE_RESOLUTION_TIME = 'issue_resolution_time',
  CUSTOM = 'custom',
}

export enum PerformancePeriodType {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUAL = 'semi_annual',
  ANNUAL = 'annual',
  CUSTOM = 'custom',
}

export enum PerformanceTrend {
  IMPROVING = 'improving',
  STABLE = 'stable',
  DECLINING = 'declining',
  VOLATILE = 'volatile',
}

@Entity('supplier_portal_performance')
@Index(['organizationId', 'supplierId', 'metricType', 'periodType', 'periodStart'])
@Index(['supplierId', 'periodEnd'])
@Index(['metricType', 'periodType', 'periodEnd'])
export class SupplierPortalPerformance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: PerformanceMetricType })
  metricType: PerformanceMetricType;

  @Column({ type: 'enum', enum: PerformancePeriodType })
  periodType: PerformancePeriodType;

  @Column({ type: 'date' })
  periodStart: Date;

  @Column({ type: 'date' })
  periodEnd: Date;

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  value: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  target: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  benchmark: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  previousPeriodValue: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  changePercentage: number;

  @Column({ type: 'enum', enum: PerformanceTrend, nullable: true })
  trend: PerformanceTrend;

  @Column({ type: 'jsonb', nullable: true })
  breakdown: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  details: {
    totalOrders?: number;
    onTimeOrders?: number;
    totalLines?: number;
    accurateLines?: number;
    rejectedLines?: number;
    avgResponseTimeHours?: number;
    totalIssues?: number;
    resolvedIssues?: number;
    avgResolutionTimeHours?: number;
    sampleSize?: number;
    dataQualityScore?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    dataSource?: string;
    calculationMethod?: string;
    confidenceLevel?: number;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Supplier, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ type: 'uuid' })
  supplierId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}