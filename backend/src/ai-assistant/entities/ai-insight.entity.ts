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
import { AiAssistantEntity } from './ai-assistant.entity';

export enum InsightType {
  SUPPLIER_RECOMMENDATION = 'supplier_recommendation',
  COST_OPTIMIZATION = 'cost_optimization',
  RISK_ALERT = 'risk_alert',
  DEMAND_FORECAST = 'demand_forecast',
  INVENTORY_OPTIMIZATION = 'inventory_optimization',
  PROCUREMENT_OPPORTUNITY = 'procurement_opportunity',
  MARKET_TREND = 'market_trend',
  ANOMALY_DETECTION = 'anomaly_detection',
  PERFORMANCE_BENCHMARK = 'performance_benchmark',
  COMPLIANCE_CHECK = 'compliance_check',
  FRAUD_INDICATOR = 'fraud_indicator',
  NEGOTIATION_STRATEGY = 'negotiation_strategy',
  WORKFLOW_IMPROVEMENT = 'workflow_improvement',
  CUSTOM = 'custom',
}

export enum InsightSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum InsightStatus {
  PENDING = 'pending',
  REVIEWED = 'reviewed',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  IMPLEMENTED = 'implemented',
  DISMISSED = 'dismissed',
  EXPIRED = 'expired',
}

@Entity('ai_insights')
@Index(['organization_id', 'status'])
@Index(['type', 'severity'])
@Index(['assistant_id', 'created_at'])
@Index(['resource_type', 'resource_id'])
export class AiInsightEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  assistant_id: string;

  @Column({ type: 'uuid', nullable: true })
  conversation_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({
    type: 'enum',
    enum: InsightType,
  })
  type: InsightType;

  @Column({
    type: 'enum',
    enum: InsightSeverity,
    default: InsightSeverity.MEDIUM,
  })
  severity: InsightSeverity;

  @Column({
    type: 'enum',
    enum: InsightStatus,
    default: InsightStatus.PENDING,
  })
  status: InsightStatus;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text', nullable: true })
  reasoning: string;

  @Column({ type: 'jsonb', default: {} })
  data: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  evidence: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  recommendations: Record<string, any>;

  @Column({ type: 'varchar', length: 100, nullable: true })
  resource_type: string;

  @Column({ type: 'uuid', nullable: true })
  resource_id: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  estimated_impact_value: number;

  @Column({ type: 'varchar', length: 10, nullable: true })
  impact_currency: string;

  @Column({ type: 'timestamp', nullable: true })
  expires_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  reviewed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string;

  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @Column({ type: 'timestamp', nullable: true })
  implemented_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => AiAssistantEntity, (assistant) => assistant.insights)
  @JoinColumn({ name: 'assistant_id' })
  assistant: AiAssistantEntity;
}
