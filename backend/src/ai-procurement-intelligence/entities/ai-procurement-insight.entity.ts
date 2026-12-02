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

export enum ProcurementInsightType {
  SPEND_ANALYSIS = 'spend_analysis',
  SUPPLIER_PERFORMANCE = 'supplier_performance',
  DEMAND_FORECAST = 'demand_forecast',
  COST_SAVINGS_OPPORTUNITY = 'cost_savings_opportunity',
  RISK_ALERT = 'risk_alert',
  CONTRACT_OPTIMIZATION = 'contract_optimization',
  INVENTORY_OPTIMIZATION = 'inventory_optimization',
  MARKET_INTELLIGENCE = 'market_intelligence',
  COMPLIANCE_CHECK = 'compliance_check',
  SUSTAINABILITY_SCORE = 'sustainability_score',
}

export enum InsightSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum InsightStatus {
  NEW = 'new',
  IN_REVIEW = 'in_review',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  IMPLEMENTED = 'implemented',
  DISMISSED = 'dismissed',
}

@Entity('ai_procurement_insights')
@Index(['organizationId', 'type', 'status'])
@Index(['organizationId', 'severity', 'createdAt'])
@Index(['organizationId', 'supplierId', 'type'])
export class AiProcurementInsight {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'enum',
    enum: ProcurementInsightType,
  })
  type: ProcurementInsightType;

  @Column({ length: 500 })
  title: string;

  @Column('text')
  description: string;

  @Column({
    type: 'enum',
    enum: InsightSeverity,
    default: InsightSeverity.MEDIUM,
  })
  severity: InsightSeverity;

  @Column({
    type: 'enum',
    enum: InsightStatus,
    default: InsightStatus.NEW,
  })
  status: InsightStatus;

  @Column({ name: 'supplier_id', nullable: true })
  supplierId: string;

  @Column({ name: 'category_id', nullable: true })
  categoryId: string;

  @Column({ name: 'contract_id', nullable: true })
  contractId: string;

  @Column({ name: 'product_id', nullable: true })
  productId: string;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, unknown>;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  estimatedSavings: number;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  estimatedCost: number;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  confidenceScore: number;

  @Column({ name: 'recommended_action', nullable: true })
  recommendedAction: string;

  @Column('jsonb', { nullable: true })
  supportingData: Record<string, unknown>;

  @Column({ name: 'reviewed_by', nullable: true })
  reviewedBy: string;

  @Column({ name: 'reviewed_at', nullable: true })
  reviewedAt: Date;

  @Column({ name: 'review_notes', nullable: true })
  reviewNotes: string;

  @Column({ name: 'implemented_at', nullable: true })
  implementedAt: Date;

  @Column({ name: 'implementation_notes', nullable: true })
  implementationNotes: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}