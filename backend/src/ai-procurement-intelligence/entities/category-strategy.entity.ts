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
import { SpendCategory } from './spend-category.entity';
import { User } from '../../iam/entities/user.entity';

export enum CategoryStrategyStatus {
  DRAFT = 'draft',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  IN_EXECUTION = 'in_execution',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
  ARCHIVED = 'archived',
}

export enum CategoryStrategyApproach {
  LEVERAGE = 'leverage',
  STRATEGIC = 'strategic',
  BOTTLENECK = 'bottleneck',
  ROUTINE = 'routine',
  CONSOLIDATE = 'consolidate',
  DIVERSIFY = 'diversify',
  /**
   * Bring the category in-house. The stored value stays `insource` so
   * existing rows and dashboards keep working; only the TypeScript member
   * name is corrected to match the vocabulary used by the strategy engine
   * (`INSOURCE`) across every playbook and recommendation it emits.
   */
  INSOURCE = 'insource',
  OUTSOURCE = 'outsource',
  PARTNER = 'partner',
  INNOVATE = 'innovate',
}

export enum CategoryMaturity {
  AD_HOC = 'ad_hoc',
  DEFINED = 'defined',
  MANAGED = 'managed',
  OPTIMIZED = 'optimized',
  INNOVATIVE = 'innovative',
}

@Entity('ai_category_strategies')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'approach'])
export class CategoryStrategy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'category_id', type: 'uuid' })
  category_id: string;

  @ManyToOne(() => SpendCategory)
  @JoinColumn({ name: 'category_id' })
  category: SpendCategory;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'status', type: 'simple-enum', enum: CategoryStrategyStatus, default: CategoryStrategyStatus.DRAFT })
  status: CategoryStrategyStatus;

  @Column({ name: 'approach', type: 'simple-enum', enum: CategoryStrategyApproach })
  approach: CategoryStrategyApproach;

  @Column({ name: 'maturity_level', type: 'simple-enum', enum: CategoryMaturity, default: CategoryMaturity.AD_HOC })
  maturity_level: CategoryMaturity;

  @Column({ name: 'target_maturity', type: 'simple-enum', enum: CategoryMaturity, default: CategoryMaturity.MANAGED })
  target_maturity: CategoryMaturity;

  @Column({ name: 'annual_spend', type: 'decimal', precision: 18, scale: 2, default: 0 })
  annual_spend: number;

  @Column({ name: 'supplier_count', type: 'int', default: 0 })
  supplier_count: number;

  @Column({ name: 'contract_coverage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  contract_coverage: number;

  @Column({ name: 'savings_target', type: 'decimal', precision: 18, scale: 2, default: 0 })
  savings_target: number;

  @Column({ name: 'savings_achieved', type: 'decimal', precision: 18, scale: 2, default: 0 })
  savings_achieved: number;

  @Column({ name: 'risk_level', type: 'varchar', length: 20, default: 'medium' })
  risk_level: string;

  @Column({ name: 'complexity_level', type: 'varchar', length: 20, default: 'medium' })
  complexity_level: string;

  @Column({ name: 'market_attractiveness', type: 'decimal', precision: 5, scale: 2, default: 0 })
  market_attractiveness: number;

  @Column({ name: 'competitive_intensity', type: 'decimal', precision: 5, scale: 2, default: 0 })
  competitive_intensity: number;

  @Column({ name: 'supplier_power', type: 'decimal', precision: 5, scale: 2, default: 0 })
  supplier_power: number;

  @Column({ name: 'buyer_power', type: 'decimal', precision: 5, scale: 2, default: 0 })
  buyer_power: number;

  @Column({ name: 'substitution_threat', type: 'decimal', precision: 5, scale: 2, default: 0 })
  substitution_threat: number;

  @Column({ name: 'new_entrant_threat', type: 'decimal', precision: 5, scale: 2, default: 0 })
  new_entrant_threat: number;

  @Column({ name: 'key_objectives', type: 'simple-json', default: '[]' })
  key_objectives: any[];

  @Column({ name: 'strategic_initiatives', type: 'simple-json', default: '[]' })
  strategic_initiatives: any[];

  @Column({ name: 'sourcing_strategy', type: 'simple-json', default: '{}' })
  sourcing_strategy: Record<string, any>;

  @Column({ name: 'supplier_management_strategy', type: 'simple-json', default: '{}' })
  supplier_management_strategy: Record<string, any>;

  @Column({ name: 'contract_strategy', type: 'simple-json', default: '{}' })
  contract_strategy: Record<string, any>;

  @Column({ name: 'risk_management_strategy', type: 'simple-json', default: '{}' })
  risk_management_strategy: Record<string, any>;

  @Column({ name: 'performance_targets', type: 'simple-json', default: '{}' })
  performance_targets: Record<string, any>;

  @Column({ name: 'kpis', type: 'simple-json', default: '[]' })
  kpis: any[];

  @Column({ name: 'timeline', type: 'simple-json', default: '{}' })
  timeline: Record<string, any>;

  @Column({ name: 'budget', type: 'decimal', precision: 18, scale: 2, default: 0 })
  budget: number;

  @Column({ name: 'resource_requirements', type: 'simple-json', default: '{}' })
  resource_requirements: Record<string, any>;

  @Column({ name: 'stakeholders', type: 'simple-json', default: '[]' })
  stakeholders: any[];

  @Column({ name: 'governance_model', type: 'simple-json', default: '{}' })
  governance_model: Record<string, any>;

  @Column({ name: 'approved_by', type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ name: 'approved_at', type: Date, nullable: true })
  approved_at: Date;

  @Column({ name: 'owner', type: 'uuid', nullable: true })
  owner: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner' })
  owner_user: User;

  @Column({ name: 'progress_percentage', type: 'int', default: 0 })
  progress_percentage: number;

  @Column({ name: 'last_review_date', type: Date, nullable: true })
  last_review_date: Date;

  @Column({ name: 'next_review_date', type: Date, nullable: true })
  next_review_date: Date;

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
