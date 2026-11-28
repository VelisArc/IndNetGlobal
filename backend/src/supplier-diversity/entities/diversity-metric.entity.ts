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
import { SupplierDiversityProfileEntity } from './supplier-diversity-profile.entity';

export enum MetricType {
  SPEND = 'spend',
  COUNT = 'count',
  PERCENTAGE = 'percentage',
  GROWTH = 'growth',
  TIER1 = 'tier1',
  TIER2 = 'tier2',
  CONTRACT_VALUE = 'contract_value',
  CONTRACT_COUNT = 'contract_count',
  SUPPLIER_COUNT = 'supplier_count',
  JOBS_CREATED = 'jobs_created',
  ECONOMIC_IMPACT = 'economic_impact',
}

export enum MetricPeriod {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  ANNUAL = 'annual',
  YTD = 'ytd',
  CUSTOM = 'custom',
}

export enum MetricCategory {
  OVERALL = 'overall',
  BY_CATEGORY = 'by_category',
  BY_NAICS = 'by_naics',
  BY_REGION = 'by_region',
  BY_CONTRACT_TYPE = 'by_contract_type',
  TIER1_VS_TIER2 = 'tier1_vs_tier2',
  PRIME_VS_SUBCONTRACTOR = 'prime_vs_subcontractor',
}

@Entity('diversity_metrics')
@Index(['profile_id', 'metric_type', 'period'])
@Index(['organization_id', 'period_start', 'period_end'])
@Index(['category', 'metric_type'])
export class DiversityMetricEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  profile_id: string;

  @ManyToOne(() => SupplierDiversityProfileEntity, (p) => p.metrics, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'profile_id' })
  profile: SupplierDiversityProfileEntity;

  @Column({ type: 'uuid' })
  organization_id: string; // Buyer organization

  @Column({
    type: 'enum',
    enum: MetricType,
  })
  metric_type: MetricType;

  @Column({
    type: 'enum',
    enum: MetricPeriod,
  })
  period: MetricPeriod;

  @Column()
  period_start: Date;

  @Column()
  period_end: Date;

  @Column({
    type: 'enum',
    enum: MetricCategory,
    default: MetricCategory.OVERALL,
  })
  category: MetricCategory;

  @Column({ length: 100, nullable: true })
  diversity_category: string; // Specific diversity category if BY_CATEGORY

  @Column({ length: 100, nullable: true })
  naics_code: string;

  @Column({ length: 100, nullable: true })
  region: string;

  @Column('numeric', { precision: 20, scale: 2 })
  value: number;

  @Column({ length: 20, default: 'USD' })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  breakdown: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  targets: {
    target_value: number;
    target_date: Date;
    baseline_value: number;
    baseline_date: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  benchmark: {
    industry_average: number;
    top_quartile: number;
    peer_group_average: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}