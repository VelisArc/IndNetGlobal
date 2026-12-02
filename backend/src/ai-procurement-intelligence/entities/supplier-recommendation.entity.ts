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
import { Organization } from '../../iam/entities/organization.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { User } from '../../iam/entities/user.entity';

export enum SupplierRecommendationType {
  NEW_SUPPLIER = 'new_supplier',
  ALTERNATIVE_SUPPLIER = 'alternative_supplier',
  STRATEGIC_PARTNER = 'strategic_partner',
  DIVERSIFICATION = 'diversification',
  COST_REDUCTION = 'cost_reduction',
  RISK_MITIGATION = 'risk_mitigation',
  INNOVATION_PARTNER = 'innovation_partner',
  SUSTAINABILITY = 'sustainability',
  LOCAL_SOURCING = 'local_sourcing',
  CAPACITY_EXPANSION = 'capacity_expansion',
}

export enum SupplierRecommendationStatus {
  GENERATED = 'generated',
  REVIEWING = 'reviewing',
  SHORTLISTED = 'shortlisted',
  CONTACTED = 'contacted',
  NEGOTIATING = 'negotiating',
  QUALIFIED = 'qualified',
  ONBOARDED = 'onboarded',
  REJECTED = 'rejected',
  ON_HOLD = 'on_hold',
}

export enum SupplierRecommendationPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('ai_supplier_recommendations')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'recommended_supplier_id'])
@Index(['organization_id', 'priority'])
export class SupplierRecommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'recommended_supplier_id', type: 'uuid' })
  recommended_supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'recommended_supplier_id' })
  recommended_supplier: SupplierProfile;

  @Column({ name: 'current_supplier_id', type: 'uuid', nullable: true })
  current_supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'current_supplier_id' })
  current_supplier: SupplierProfile;

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  category_id: string;

  @Column({ name: 'type', type: 'simple-enum', enum: SupplierRecommendationType })
  type: SupplierRecommendationType;

  @Column({ name: 'status', type: 'simple-enum', enum: SupplierRecommendationStatus, default: SupplierRecommendationStatus.GENERATED })
  status: SupplierRecommendationStatus;

  @Column({ name: 'priority', type: 'simple-enum', enum: SupplierRecommendationPriority, default: SupplierRecommendationPriority.MEDIUM })
  priority: SupplierRecommendationPriority;

  @Column({ name: 'title', type: 'varchar', length: 255 })
  title: string;

  @Column({ name: 'rationale', type: 'text' })
  rationale: string;

  @Column({ name: 'match_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  match_score: number;

  @Column({ name: 'capability_match', type: 'decimal', precision: 5, scale: 2, default: 0 })
  capability_match: number;

  @Column({ name: 'cost_competitiveness', type: 'decimal', precision: 5, scale: 2, default: 0 })
  cost_competitiveness: number;

  @Column({ name: 'quality_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  quality_score: number;

  @Column({ name: 'reliability_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  reliability_score: number;

  @Column({ name: 'innovation_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  innovation_score: number;

  @Column({ name: 'sustainability_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  sustainability_score: number;

  @Column({ name: 'risk_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  risk_score: number;

  @Column({ name: 'financial_health_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  financial_health_score: number;

  @Column({ name: 'estimated_annual_savings', type: 'decimal', precision: 18, scale: 2, default: 0 })
  estimated_annual_savings: number;

  @Column({ name: 'estimated_cost_avoidance', type: 'decimal', precision: 18, scale: 2, default: 0 })
  estimated_cost_avoidance: number;

  @Column({ name: 'switching_cost', type: 'decimal', precision: 18, scale: 2, default: 0 })
  switching_cost: number;

  @Column({ name: 'transition_timeline_weeks', type: 'int', default: 0 })
  transition_timeline_weeks: number;

  @Column({ name: 'key_strengths', type: 'simple-json', default: '[]' })
  key_strengths: string[];

  @Column({ name: 'key_concerns', type: 'simple-json', default: '[]' })
  key_concerns: string[];

  @Column({ name: 'evaluation_criteria', type: 'simple-json', default: '{}' })
  evaluation_criteria: Record<string, any>;

  @Column({ name: 'comparison_data', type: 'simple-json', default: '{}' })
  comparison_data: Record<string, any>;

  @Column({ name: 'required_certifications', type: 'simple-json', default: '[]' })
  required_certifications: string[];

  @Column({ name: 'supplier_certifications', type: 'simple-json', default: '[]' })
  supplier_certifications: string[];

  @Column({ name: 'gap_analysis', type: 'simple-json', default: '{}' })
  gap_analysis: Record<string, any>;

  @Column({ name: 'next_steps', type: 'simple-json', default: '[]' })
  next_steps: any[];

  @Column({ name: 'assigned_to', type: 'uuid', nullable: true })
  assigned_to: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User;

  @Column({ name: 'reviewed_at', type: Date, nullable: true })
  reviewed_at: Date;

  @Column({ name: 'decision_rationale', type: 'text', nullable: true })
  decision_rationale: string;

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