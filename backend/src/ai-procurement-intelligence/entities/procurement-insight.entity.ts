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
import { User } from '../../iam/entities/user.entity';

export enum InsightType {
  SPEND_ANALYSIS = 'spend_analysis',
  SUPPLIER_PERFORMANCE = 'supplier_performance',
  MARKET_TREND = 'market_trend',
  RISK_ALERT = 'risk_alert',
  OPPORTUNITY = 'opportunity',
  ANOMALY = 'anomaly',
  RECOMMENDATION = 'recommendation',
  BENCHMARK = 'benchmark',
  COMPLIANCE = 'compliance',
  SUSTAINABILITY = 'sustainability',
}

export enum InsightSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum InsightStatus {
  NEW = 'new',
  ACKNOWLEDGED = 'acknowledged',
  INVESTIGATING = 'investigating',
  ACTIONED = 'actioned',
  DISMISSED = 'dismissed',
  EXPIRED = 'expired',
}

@Entity('ai_procurement_insights')
@Index(['organization_id', 'type'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'created_at'])
export class ProcurementInsight {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'type', type: 'simple-enum', enum: InsightType })
  type: InsightType;

  @Column({ name: 'title', type: 'varchar', length: 255 })
  title: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'severity', type: 'simple-enum', enum: InsightSeverity, default: InsightSeverity.MEDIUM })
  severity: InsightSeverity;

  @Column({ name: 'status', type: 'simple-enum', enum: InsightStatus, default: InsightStatus.NEW })
  status: InsightStatus;

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  category_id: string;

  @Column({ name: 'supplier_id', type: 'uuid', nullable: true })
  supplier_id: string;

  @Column({ name: 'product_id', type: 'uuid', nullable: true })
  product_id: string;

  @Column({ name: 'confidence_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ name: 'impact_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  impact_score: number;

  @Column({ name: 'urgency_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  urgency_score: number;

  @Column({ name: 'estimated_financial_impact', type: 'decimal', precision: 18, scale: 2, default: 0 })
  estimated_financial_impact: number;

  @Column({ name: 'supporting_data', type: 'simple-json', default: '{}' })
  supporting_data: Record<string, any>;

  @Column({ name: 'evidence', type: 'simple-json', default: '[]' })
  evidence: any[];

  @Column({ name: 'recommended_actions', type: 'simple-json', default: '[]' })
  recommended_actions: any[];

  @Column({ name: 'key_metrics', type: 'simple-json', default: '{}' })
  key_metrics: Record<string, any>;

  @Column({ name: 'trend_data', type: 'simple-json', default: '[]' })
  trend_data: any[];

  @Column({ name: 'comparison_data', type: 'simple-json', default: '{}' })
  comparison_data: Record<string, any>;

  @Column({ name: 'affected_entities', type: 'simple-json', default: '[]' })
  affected_entities: any[];

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'is_recurring', type: 'boolean', default: false })
  is_recurring: boolean;

  @Column({ name: 'recurrence_pattern', type: 'simple-json', nullable: true })
  recurrence_pattern: Record<string, any>;

  @Column({ name: 'acknowledged_by', type: 'uuid', nullable: true })
  acknowledged_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'acknowledged_by' })
  acknowledger: User;

  @Column({ name: 'acknowledged_at', type: Date, nullable: true })
  acknowledged_at: Date;

  @Column({ name: 'actioned_by', type: 'uuid', nullable: true })
  actioned_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'actioned_by' })
  actioner: User;

  @Column({ name: 'actioned_at', type: Date, nullable: true })
  actioned_at: Date;

  @Column({ name: 'action_taken', type: 'text', nullable: true })
  action_taken: string;

  @Column({ name: 'outcome', type: 'simple-json', nullable: true })
  outcome: Record<string, any>;

  @Column({ name: 'dismissed_by', type: 'uuid', nullable: true })
  dismissed_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'dismissed_by' })
  dismisser: User;

  @Column({ name: 'dismissed_at', type: Date, nullable: true })
  dismissed_at: Date;

  @Column({ name: 'dismissal_reason', type: 'text', nullable: true })
  dismissal_reason: string;

  @Column({ name: 'expires_at', type: Date, nullable: true })
  expires_at: Date;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}