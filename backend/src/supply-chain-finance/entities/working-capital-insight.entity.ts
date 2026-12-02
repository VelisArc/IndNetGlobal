import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum InsightType {
  DSO_TREND = 'dso_trend',
  DPO_TREND = 'dpo_trend',
  CCC_OPTIMIZATION = 'ccc_optimization',
  CASH_FORECAST = 'cash_forecast',
  LIQUIDITY_RISK = 'liquidity_risk',
  PAYMENT_TERM_OPTIMIZATION = 'payment_term_optimization',
  DISCOUNT_OPPORTUNITY = 'discount_opportunity',
  CONCENTRATION_RISK = 'concentration_risk',
  SEASONAL_PATTERN = 'seasonal_pattern',
  WORKING_CAPITAL_GAP = 'working_capital_gap',
}

export enum InsightSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('working_capital_insights')
@Index(['organizationId', 'type'])
@Index(['organizationId', 'severity'])
export class WorkingCapitalInsight {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'varchar', length: 50 })
  type: InsightType;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50, default: InsightSeverity.MEDIUM })
  severity: InsightSeverity;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  financialImpact: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 50 })
  confidence: number;

  @Column({ type: 'simple-json', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  evidence: string[];

  @Column({ type: 'simple-json', nullable: true })
  recommendations: Array<{
    action: string;
    priority: string;
    effort: string;
    expectedBenefit: number;
    timeline: string;
  }>;

  @Column({ type: 'boolean', default: false })
  acknowledged: boolean;

  @Column({ type: 'uuid', nullable: true })
  acknowledgedById: string;

  @Column({ type: Date, nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
