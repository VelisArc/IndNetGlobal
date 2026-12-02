import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { SpendAnalysis } from './spend-analysis.entity';
import { SpendCategory } from './spend-category.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum SpendTrendPeriod {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
}

export enum SpendTrendDirection {
  INCREASING = 'increasing',
  DECREASING = 'decreasing',
  STABLE = 'stable',
  VOLATILE = 'volatile',
}

@Entity('ai_spend_trends')
@Index(['organization_id', 'period', 'period_start'])
@Index(['organization_id', 'category_id', 'period'])
export class SpendTrend {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'analysis_id', type: 'uuid' })
  analysis_id: string;

  @ManyToOne(() => SpendAnalysis, (analysis) => analysis.trends)
  @JoinColumn({ name: 'analysis_id' })
  analysis: SpendAnalysis;

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  category_id: string;

  @ManyToOne(() => SpendCategory, (category) => category.trends)
  @JoinColumn({ name: 'category_id' })
  category: SpendCategory;

  @Column({ name: 'period', type: 'simple-enum', enum: SpendTrendPeriod })
  period: SpendTrendPeriod;

  @Column({ name: 'period_start', type: Date })
  period_start: Date;

  @Column({ name: 'period_end', type: Date })
  period_end: Date;

  @Column({ name: 'spend_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  spend_amount: number;

  @Column({ name: 'transaction_count', type: 'int', default: 0 })
  transaction_count: number;

  @Column({ name: 'supplier_count', type: 'int', default: 0 })
  supplier_count: number;

  @Column({ name: 'avg_transaction_value', type: 'decimal', precision: 18, scale: 2, default: 0 })
  avg_transaction_value: number;

  @Column({ name: 'period_over_period_change', type: 'decimal', precision: 10, scale: 4, default: 0 })
  period_over_period_change: number;

  @Column({ name: 'year_over_year_change', type: 'decimal', precision: 10, scale: 4, default: 0 })
  year_over_year_change: number;

  @Column({ name: 'trend_direction', type: 'simple-enum', enum: SpendTrendDirection })
  trend_direction: SpendTrendDirection;

  @Column({ name: 'trend_strength', type: 'decimal', precision: 5, scale: 4, default: 0 })
  trend_strength: number;

  @Column({ name: 'seasonality_index', type: 'decimal', precision: 5, scale: 4, default: 1 })
  seasonality_index: number;

  @Column({ name: 'forecast_next_period', type: 'decimal', precision: 18, scale: 2, default: 0 })
  forecast_next_period: number;

  @Column({ name: 'forecast_confidence', type: 'decimal', precision: 5, scale: 2, default: 0 })
  forecast_confidence: number;

  @Column({ name: 'anomaly_detected', type: 'boolean', default: false })
  anomaly_detected: boolean;

  @Column({ name: 'anomaly_details', type: 'simple-json', nullable: true })
  anomaly_details: Record<string, any>;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}
