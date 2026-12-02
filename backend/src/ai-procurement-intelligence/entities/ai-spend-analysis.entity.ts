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
import { Organization } from '../../iam/entities/organization.entity';

export enum SpendAnalysisType {
  CATEGORY = 'category',
  SUPPLIER = 'supplier',
  DEPARTMENT = 'department',
  REGION = 'region',
  PRODUCT = 'product',
  CONTRACT = 'contract',
  PAYMENT_TERMS = 'payment_terms',
  MAVERICK = 'maverick',
  TAIL_SPEND = 'tail_spend',
  CONSOLIDATION = 'consolidation',
}

export enum SpendAnalysisPeriod {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
  CUSTOM = 'custom',
}

@Entity('ai_spend_analyses')
@Index(['organizationId', 'type', 'periodStart'])
@Index(['organizationId', 'status', 'createdAt'])
export class AiSpendAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'enum',
    enum: SpendAnalysisType,
  })
  type: SpendAnalysisType;

  @Column({
    type: 'enum',
    enum: SpendAnalysisPeriod,
    default: SpendAnalysisPeriod.MONTHLY,
  })
  period: SpendAnalysisPeriod;

  @Column({ name: 'period_start', type: Date })
  periodStart: Date;

  @Column({ name: 'period_end', type: Date })
  periodEnd: Date;

  @Column({ length: 500 })
  title: string;

  @Column('text', { nullable: true })
  description: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  totalSpend: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  managedSpend: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  unmanagedSpend: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  managedSpendPercentage: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  potentialSavings: number;

  @Column('jsonb', { nullable: true })
  categoryBreakdown: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  supplierBreakdown: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  departmentBreakdown: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  regionBreakdown: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  topOpportunities: Record<string, unknown>[];

  @Column('jsonb', { nullable: true })
  maverickSpendDetails: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  tailSpendDetails: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  consolidationOpportunities: Record<string, unknown>[];

  @Column('jsonb', { nullable: true })
  paymentTermsAnalysis: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  aiRecommendations: Record<string, unknown>[];

  @Column('jsonb', { nullable: true })
  charts: Record<string, unknown>;

  @Column({ name: 'generated_by', nullable: true })
  generatedBy: string;

  @Column({ name: 'reviewed_by', nullable: true })
  reviewedBy: string;

  @Column({ name: 'reviewed_at', nullable: true })
  reviewedAt: Date;

  @Column({ name: 'status', default: 'draft' })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
