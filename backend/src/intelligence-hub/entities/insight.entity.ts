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
import { IntelligenceHubEntity } from './intelligence-hub.entity';

export enum InsightType {
  TREND = 'trend',
  ANOMALY = 'anomaly',
  OPPORTUNITY = 'opportunity',
  RISK = 'risk',
  RECOMMENDATION = 'recommendation',
  PREDICTION = 'prediction',
  CORRELATION = 'correlation',
  BENCHMARK = 'benchmark',
  ALERT = 'alert',
  OPTIMIZATION = 'optimization',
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
  IN_PROGRESS = 'in_progress',
  RESOLVED = 'resolved',
  DISMISSED = 'dismissed',
  EXPIRED = 'expired',
}

export enum InsightSource {
  AI_MODEL = 'ai_model',
  RULE_ENGINE = 'rule_engine',
  STATISTICAL_ANALYSIS = 'statistical_analysis',
  USER_INPUT = 'user_input',
  EXTERNAL_FEED = 'external_feed',
  CROSS_MODULE_CORRELATION = 'cross_module_correlation',
  PREDICTIVE_MODEL = 'predictive_model',
  SIMULATION = 'simulation',
}

@Entity('insights')
@Index(['organization_id', 'module_type'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'created_at'])
@Index(['correlation_id'])
export class InsightEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @Column({
    name: 'module_type',
    type: 'enum',
    enum: ['procurement', 'inventory', 'supply_chain', 'finance', 'sales', 'operations', 'hr', 'risk', 'compliance', 'sustainability', 'customer', 'logistics', 'manufacturing', 'quality', 'project'],
  })
  module_type: string;

  @Column({
    name: 'insight_type',
    type: 'enum',
    enum: InsightType,
  })
  insight_type: InsightType;

  @Column({
    name: 'severity',
    type: 'enum',
    enum: InsightSeverity,
    default: InsightSeverity.INFO,
  })
  severity: InsightSeverity;

  @Column({
    name: 'status',
    type: 'enum',
    enum: InsightStatus,
    default: InsightStatus.NEW,
  })
  status: InsightStatus;

  @Column({
    name: 'source',
    type: 'enum',
    enum: InsightSource,
  })
  source: InsightSource;

  @Column({ name: 'title', length: 500 })
  title: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'summary', type: 'text', nullable: true })
  summary: string;

  @Column({ name: 'recommendation', type: 'text', nullable: true })
  recommendation: string;

  @Column({ name: 'impact_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  impact_score: number;

  @Column({ name: 'confidence_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ name: 'urgency_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  urgency_score: number;

  @Column({ name: 'data_points', type: 'jsonb', default: [] })
  data_points: any[];

  @Column({ name: 'supporting_evidence', type: 'jsonb', default: {} })
  supporting_evidence: Record<string, any>;

  @Column({ name: 'affected_entities', type: 'jsonb', default: [] })
  affected_entities: Array<{ type: string; id: string; name?: string }>;

  @Column({ name: 'related_insights', type: 'jsonb', default: [] })
  related_insights: string[];

  @Column({ name: 'correlation_id', nullable: true })
  correlation_id: string;

  @Column({ name: 'triggered_by', type: 'jsonb', nullable: true })
  triggered_by: Record<string, any>;

  @Column({ name: 'valid_from', type: 'timestamptz', nullable: true })
  valid_from: Date;

  @Column({ name: 'valid_until', type: 'timestamptz', nullable: true })
  valid_until: Date;

  @Column({ name: 'acknowledged_by', nullable: true })
  acknowledged_by: string;

  @Column({ name: 'acknowledged_at', type: 'timestamptz', nullable: true })
  acknowledged_at: Date;

  @Column({ name: 'resolved_by', nullable: true })
  resolved_by: string;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolved_at: Date;

  @Column({ name: 'resolution_notes', type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ name: 'tags', type: 'jsonb', default: [] })
  tags: string[];

  @Column({ name: 'created_by', nullable: true })
  created_by: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @ManyToOne(() => IntelligenceHubEntity, { nullable: true })
  @JoinColumn({ name: 'hub_id' })
  hub: IntelligenceHubEntity;

  @Column({ name: 'hub_id', nullable: true })
  hub_id: string;
}