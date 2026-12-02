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
import { User } from '../../iam/entities/user.entity';
import { AiModel } from './ai-model.entity';

export enum AiRecommendationType {
  REORDER = 'reorder',
  SUPPLIER_SWITCH = 'supplier_switch',
  PRICE_NEGOTIATION = 'price_negotiation',
  INVENTORY_TRANSFER = 'inventory_transfer',
  CONTRACT_RENEWAL = 'contract_renewal',
  SPEND_CONSOLIDATION = 'spend_consolidation',
  CATEGORY_EXPANSION = 'category_expansion',
  RISK_MITIGATION = 'risk_mitigation',
  PROCESS_OPTIMIZATION = 'process_optimization',
  COMPLIANCE_ACTION = 'compliance_action',
  SUSTAINABILITY_IMPROVEMENT = 'sustainability_improvement',
  DEMAND_SHAPING = 'demand_shaping',
  WAREHOUSE_OPTIMIZATION = 'warehouse_optimization',
  PAYMENT_TERMS = 'payment_terms',
  CUSTOM = 'custom',
}

export enum AiRecommendationPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

export enum AiRecommendationStatus {
  PENDING = 'pending',
  REVIEWING = 'reviewing',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  IMPLEMENTED = 'implemented',
  EXPIRED = 'expired',
  SUPERSEDED = 'superseded',
}

@Entity('ai_recommendations')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'priority'])
@Index(['target_type', 'target_id'])
@Index(['model_id', 'created_at'])
@Index(['organization_id', 'created_at'])
export class AiRecommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => AiModel, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: AiModel;

  @Column({ type: 'simple-enum', enum: AiRecommendationType })
  type: AiRecommendationType;

  @Column({ type: 'simple-enum', enum: AiRecommendationPriority })
  priority: AiRecommendationPriority;

  @Column({ type: 'simple-enum', enum: AiRecommendationStatus, default: AiRecommendationStatus.PENDING })
  status: AiRecommendationStatus;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  target_type: string;

  @Column({ type: 'uuid', nullable: true })
  target_id: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  estimated_savings: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  roi_percentage: number;

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  confidence_score: number;

  @Column({ type: 'simple-json', nullable: true })
  reasoning: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  supporting_data: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  implementation_steps: string[];

  @Column({ type: 'simple-json', nullable: true })
  required_resources: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  risk_assessment: Record<string, any>;

  @Column({ type: Date, nullable: true })
  valid_until: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User;

  @Column({ type: Date, nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @Column({ type: 'uuid', nullable: true })
  implemented_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'implemented_by' })
  implementer: User;

  @Column({ type: Date, nullable: true })
  implemented_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  implementation_result: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  actual_impact: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  superseded_by_id: string;

  @ManyToOne(() => AiRecommendation, { nullable: true })
  @JoinColumn({ name: 'superseded_by_id' })
  superseded_by: AiRecommendation;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}