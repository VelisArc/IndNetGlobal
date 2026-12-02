import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { SpendAnalysis } from './spend-analysis.entity';
import { SpendCategory } from './spend-category.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum SavingsOpportunityType {
  SUPPLIER_CONSOLIDATION = 'supplier_consolidation',
  VOLUME_LEVERAGE = 'volume_leverage',
  CONTRACT_RENEGOTIATION = 'contract_renegotiation',
  SPECIFICATION_OPTIMIZATION = 'specification_optimization',
  DEMAND_MANAGEMENT = 'demand_management',
  PROCESS_IMPROVEMENT = 'process_improvement',
  MAVERICK_SPEND_CONTROL = 'maverick_spend_control',
  TAIL_SPEND_CONSOLIDATION = 'tail_spend_consolidation',
  PAYMENT_TERMS_OPTIMIZATION = 'payment_terms_optimization',
  ALTERNATIVE_SOURCING = 'alternative_sourcing',
  BUNDLING = 'bundling',
  SUBSTITUTION = 'substitution',
}

export enum SavingsOpportunityStatus {
  IDENTIFIED = 'identified',
  VALIDATING = 'validating',
  APPROVED = 'approved',
  IN_PROGRESS = 'in_progress',
  IMPLEMENTED = 'implemented',
  REJECTED = 'rejected',
  ON_HOLD = 'on_hold',
}

export enum SavingsOpportunityComplexity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  VERY_HIGH = 'very_high',
}

@Entity('ai_savings_opportunities')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'estimated_annual_savings'])
@Index(['organization_id', 'category_id'])
export class SavingsOpportunity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'analysis_id', type: 'uuid' })
  analysis_id: string;

  @ManyToOne(() => SpendAnalysis, (analysis) => analysis.savings_opportunities)
  @JoinColumn({ name: 'analysis_id' })
  analysis: SpendAnalysis;

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  category_id: string;

  @ManyToOne(() => SpendCategory)
  @JoinColumn({ name: 'category_id' })
  category: SpendCategory;

  @Column({ name: 'title', type: 'varchar', length: 255 })
  title: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'type', type: 'simple-enum', enum: SavingsOpportunityType })
  type: SavingsOpportunityType;

  @Column({ name: 'status', type: 'simple-enum', enum: SavingsOpportunityStatus, default: SavingsOpportunityStatus.IDENTIFIED })
  status: SavingsOpportunityStatus;

  @Column({ name: 'complexity', type: 'simple-enum', enum: SavingsOpportunityComplexity })
  complexity: SavingsOpportunityComplexity;

  @Column({ name: 'estimated_annual_savings', type: 'decimal', precision: 18, scale: 2, default: 0 })
  estimated_annual_savings: number;

  @Column({ name: 'estimated_one_time_savings', type: 'decimal', precision: 18, scale: 2, default: 0 })
  estimated_one_time_savings: number;

  @Column({ name: 'estimated_implementation_cost', type: 'decimal', precision: 18, scale: 2, default: 0 })
  estimated_implementation_cost: number;

  @Column({ name: 'roi_percentage', type: 'decimal', precision: 10, scale: 2, default: 0 })
  roi_percentage: number;

  @Column({ name: 'payback_period_months', type: 'int', nullable: true })
  payback_period_months: number;

  @Column({ name: 'confidence_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ name: 'affected_spend', type: 'decimal', precision: 18, scale: 2, default: 0 })
  affected_spend: number;

  @Column({ name: 'affected_suppliers', type: 'int', default: 0 })
  affected_suppliers: number;

  @Column({ name: 'affected_categories', type: 'int', default: 0 })
  affected_categories: number;

  @Column({ name: 'current_state', type: 'simple-json', default: '{}' })
  current_state: Record<string, any>;

  @Column({ name: 'future_state', type: 'simple-json', default: '{}' })
  future_state: Record<string, any>;

  @Column({ name: 'implementation_steps', type: 'simple-json', default: '[]' })
  implementation_steps: any[];

  @Column({ name: 'key_assumptions', type: 'simple-json', default: '[]' })
  key_assumptions: any[];

  @Column({ name: 'risks', type: 'simple-json', default: '[]' })
  risks: any[];

  @Column({ name: 'dependencies', type: 'simple-json', default: '[]' })
  dependencies: any[];

  @Column({ name: 'stakeholders', type: 'simple-json', default: '[]' })
  stakeholders: any[];

  @Column({ name: 'required_approvals', type: 'simple-json', default: '[]' })
  required_approvals: any[];

  @Column({ name: 'timeline_weeks', type: 'int', default: 0 })
  timeline_weeks: number;

  @Column({ name: 'target_completion_date', type: Date, nullable: true })
  target_completion_date: Date;

  @Column({ name: 'actual_savings_realized', type: 'decimal', precision: 18, scale: 2, default: 0 })
  actual_savings_realized: number;

  @Column({ name: 'validated_by', type: 'uuid', nullable: true })
  validated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'validated_by' })
  validator: User;

  @Column({ name: 'validated_at', type: Date, nullable: true })
  validated_at: Date;

  @Column({ name: 'approved_by', type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ name: 'approved_at', type: Date, nullable: true })
  approved_at: Date;

  @Column({ name: 'implementation_owner', type: 'uuid', nullable: true })
  implementation_owner: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'implementation_owner' })
  owner: User;

  @Column({ name: 'progress_percentage', type: 'int', default: 0 })
  progress_percentage: number;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}
