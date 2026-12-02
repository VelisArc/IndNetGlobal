import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum HealthScoreBand {
  CRITICAL = 'critical',
  AT_RISK = 'at_risk',
  NEUTRAL = 'neutral',
  HEALTHY = 'healthy',
  ADVOCATE = 'advocate',
}

export enum HealthTrend {
  IMPROVING = 'improving',
  STABLE = 'stable',
  DECLINING = 'declining',
}

@Entity({ name: 'chs_customer_health_score' })
@Index(['organization_id', 'customer_id'], { unique: true })
@Index(['organization_id', 'score_band'])
@Index(['organization_id', 'trend'])
export class CustomerHealthScore {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'uuid', name: 'customer_id' })
  customerId: string;

  @Column({ type: 'varchar', length: 200, name: 'customer_name' })
  customerName: string;

  @Column({ type: 'float', name: 'overall_score' })
  overallScore: number; // 0-100

  @Column({ type: 'float', name: 'adoption_score', default: 0 })
  adoptionScore: number;

  @Column({ type: 'float', name: 'sentiment_score', default: 0 })
  sentimentScore: number;

  @Column({ type: 'float', name: 'support_score', default: 0 })
  supportScore: number;

  @Column({ type: 'float', name: 'financial_score', default: 0 })
  financialScore: number;

  @Column({ type: 'float', name: 'engagement_score', default: 0 })
  engagementScore: number;

  @Column({
    type: 'enum',
    enum: HealthScoreBand,
    name: 'score_band',
  })
  scoreBand: HealthScoreBand;

  @Column({
    type: 'enum',
    enum: HealthTrend,
    name: 'trend',
    default: HealthTrend.STABLE,
  })
  trend: HealthTrend;

  @Column({ type: 'jsonb', name: 'dimensions', default: '{}' })
  dimensions: Record<string, { score: number; weight: number; trend: HealthTrend; factors: string[] }>;

  @Column({ type: 'jsonb', name: 'risk_factors', default: '[]' })
  riskFactors: string[];

  @Column({ type: 'jsonb', name: 'opportunities', default: '[]' })
  opportunities: string[];

  @Column({ type: 'jsonb', name: 'recommended_actions', default: '[]' })
  recommendedActions: string[];

  @Column({ type: 'float', name: 'churn_probability', default: 0 })
  churnProbability: number; // 0-1

  @Column({ type: 'timestamp with time zone', name: 'last_assessed_at' })
  lastAssessedAt: Date;

  @Column({ type: 'timestamp with time zone', name: 'next_assessment_due' })
  nextAssessmentDue: Date;

  @Column({ type: 'uuid', name: 'csm_id', nullable: true })
  csmId: string | null;

  @Column({ type: 'varchar', length: 200, name: 'csm_name', nullable: true })
  csmName: string | null;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
