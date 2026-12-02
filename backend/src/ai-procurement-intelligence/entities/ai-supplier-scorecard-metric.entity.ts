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
import { AiSupplierScorecard } from './ai-supplier-scorecard.entity';

export enum MetricCategory {
  DELIVERY = 'delivery',
  QUALITY = 'quality',
  COST = 'cost',
  SERVICE = 'service',
  INNOVATION = 'innovation',
  SUSTAINABILITY = 'sustainability',
  COMPLIANCE = 'compliance',
  RISK = 'risk',
  RELATIONSHIP = 'relationship',
  TECHNOLOGY = 'technology',
}

export enum MetricType {
  QUANTITATIVE = 'quantitative',
  QUALITATIVE = 'qualitative',
  CALCULATED = 'calculated',
}

@Entity('ai_supplier_scorecard_metrics')
@Index(['scorecardId', 'category'])
@Index(['metricKey', 'periodStart'])
export class AiSupplierScorecardMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'scorecard_id' })
  scorecardId: string;

  @ManyToOne(() => AiSupplierScorecard, scorecard => scorecard.metrics)
  @JoinColumn({ name: 'scorecard_id' })
  scorecard: AiSupplierScorecard;

  @Column({ name: 'metric_key', length: 100 })
  metricKey: string;

  @Column({ length: 200 })
  metricName: string;

  @Column({
    type: 'enum',
    enum: MetricCategory,
  })
  category: MetricCategory;

  @Column({
    type: 'enum',
    enum: MetricType,
    default: MetricType.QUANTITATIVE,
  })
  type: MetricType;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  value: number;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  targetValue: number;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  previousValue: number;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  score: number;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  weight: number;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  weightedScore: number;

  @Column({ name: 'benchmark_value', type: 'decimal', precision: 10, scale: 4, nullable: true })
  benchmarkValue: number;

  @Column({ name: 'benchmark_source', nullable: true })
  benchmarkSource: string;

  @Column({ name: 'data_source', nullable: true })
  dataSource: string;

  @Column('jsonb', { nullable: true })
  calculationDetails: Record<string, unknown>;

  @Column({ name: 'period_start', type: Date, nullable: true })
  periodStart: Date;

  @Column({ name: 'period_end', type: Date, nullable: true })
  periodEnd: Date;

  @Column('jsonb', { nullable: true })
  trendData: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  aiAnalysis: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
