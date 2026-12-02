import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { AiSupplierScorecardMetric } from './ai-supplier-scorecard-metric.entity';

export enum ScorecardStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum ScorecardFrequency {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUAL = 'semi_annual',
  ANNUAL = 'annual',
  AD_HOC = 'ad_hoc',
}

@Entity('ai_supplier_scorecards')
@Index(['organizationId', 'supplierId', 'status'])
@Index(['organizationId', 'status', 'periodStart'])
export class AiSupplierScorecard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'supplier_id' })
  supplierId: string;

  @Column({ length: 200 })
  supplierName: string;

  @Column({
    type: 'enum',
    enum: ScorecardStatus,
    default: ScorecardStatus.DRAFT,
  })
  status: ScorecardStatus;

  @Column({
    type: 'enum',
    enum: ScorecardFrequency,
    default: ScorecardFrequency.QUARTERLY,
  })
  frequency: ScorecardFrequency;

  @Column({ name: 'period_start', type: Date })
  periodStart: Date;

  @Column({ name: 'period_end', type: Date })
  periodEnd: Date;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  overallScore: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  weightedScore: number;

  @Column('jsonb', { nullable: true })
  categoryScores: Record<string, number>;

  @Column('jsonb', { nullable: true })
  weights: Record<string, number>;

  @Column('jsonb', { nullable: true })
  benchmarks: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  trends: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  aiInsights: Record<string, unknown>;

  @Column({ name: 'generated_by', nullable: true })
  generatedBy: string;

  @Column({ name: 'reviewed_by', nullable: true })
  reviewedBy: string;

  @Column({ name: 'reviewed_at', nullable: true })
  reviewedAt: Date;

  @Column({ name: 'approved_by', nullable: true })
  approvedBy: string;

  @Column({ name: 'approved_at', nullable: true })
  approvedAt: Date;

  @Column('text', { nullable: true })
  notes: string;

  @Column('text', { nullable: true })
  actionPlan: string;

  @Column({ name: 'next_review_date', type: Date, nullable: true })
  nextReviewDate: Date;

  @OneToMany(() => AiSupplierScorecardMetric, metric => metric.scorecard)
  metrics: AiSupplierScorecardMetric[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
