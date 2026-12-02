import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SpendCategory } from './spend-category.entity';
import { SpendTrend } from './spend-trend.entity';
import { SavingsOpportunity } from './savings-opportunity.entity';

export enum SpendAnalysisStatus {
  DRAFT = 'draft',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum SpendAnalysisType {
  FULL = 'full',
  INCREMENTAL = 'incremental',
  CATEGORY_DEEP_DIVE = 'category_deep_dive',
  SUPPLIER_FOCUSED = 'supplier_focused',
  TAIL_SPEND = 'tail_spend',
  MAVERICK_SPEND = 'maverick_spend',
}

@Entity('ai_spend_analyses')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'analysis_type'])
@Index(['organization_id', 'period_start', 'period_end'])
export class SpendAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'analysis_type', type: 'simple-enum', enum: SpendAnalysisType })
  analysis_type: SpendAnalysisType;

  @Column({ name: 'status', type: 'simple-enum', enum: SpendAnalysisStatus, default: SpendAnalysisStatus.DRAFT })
  status: SpendAnalysisStatus;

  @Column({ name: 'period_start', type: Date })
  period_start: Date;

  @Column({ name: 'period_end', type: Date })
  period_end: Date;

  @Column({ name: 'total_spend', type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_spend: number;

  @Column({ name: 'analyzed_spend', type: 'decimal', precision: 18, scale: 2, default: 0 })
  analyzed_spend: number;

  @Column({ name: 'category_count', type: 'int', default: 0 })
  category_count: number;

  @Column({ name: 'supplier_count', type: 'int', default: 0 })
  supplier_count: number;

  @Column({ name: 'transaction_count', type: 'int', default: 0 })
  transaction_count: number;

  @Column({ name: 'savings_identified', type: 'decimal', precision: 18, scale: 2, default: 0 })
  savings_identified: number;

  @Column({ name: 'savings_realized', type: 'decimal', precision: 18, scale: 2, default: 0 })
  savings_realized: number;

  @Column({ name: 'maverick_spend_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  maverick_spend_amount: number;

  @Column({ name: 'maverick_spend_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  maverick_spend_percentage: number;

  @Column({ name: 'tail_spend_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  tail_spend_amount: number;

  @Column({ name: 'tail_spend_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  tail_spend_percentage: number;

  @Column({ name: 'consolidation_opportunities', type: 'int', default: 0 })
  consolidation_opportunities: number;

  @Column({ name: 'contract_coverage_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  contract_coverage_percentage: number;

  @Column({ name: 'preferred_supplier_usage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  preferred_supplier_usage: number;

  @Column({ name: 'data_quality_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  data_quality_score: number;

  @Column({ name: 'classification_accuracy', type: 'decimal', precision: 5, scale: 2, default: 0 })
  classification_accuracy: number;

  @Column({ name: 'configuration', type: 'simple-json', default: '{}' })
  configuration: Record<string, any>;

  @Column({ name: 'results', type: 'simple-json', default: '{}' })
  results: Record<string, any>;

  @Column({ name: 'insights', type: 'simple-json', default: '[]' })
  insights: any[];

  @Column({ name: 'recommendations', type: 'simple-json', default: '[]' })
  recommendations: any[];

  @Column({ name: 'executed_by', type: 'uuid', nullable: true })
  executed_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'executed_by' })
  executor: User;

  @Column({ name: 'started_at', type: Date, nullable: true })
  started_at: Date;

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completed_at: Date;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  error_message: string;

  @Column({ name: 'processing_duration_ms', type: 'bigint', default: 0 })
  processing_duration_ms: number;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @OneToMany(() => SpendCategory, (category) => category.analysis)
  categories: SpendCategory[];

  @OneToMany(() => SpendTrend, (trend) => trend.analysis)
  trends: SpendTrend[];

  @OneToMany(() => SavingsOpportunity, (opp) => opp.analysis)
  savings_opportunities: SavingsOpportunity[];
}
