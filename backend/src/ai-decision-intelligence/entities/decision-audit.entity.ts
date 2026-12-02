import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum AuditEventType {
  DECISION_CONTEXT_CREATED = 'decision_context_created',
  DECISION_CONTEXT_UPDATED = 'decision_context_updated',
  MODEL_INVOKED = 'model_invoked',
  RECOMMENDATION_GENERATED = 'recommendation_generated',
  RECOMMENDATION_REVIEWED = 'recommendation_reviewed',
  RECOMMENDATION_APPROVED = 'recommendation_approved',
  RECOMMENDATION_REJECTED = 'recommendation_rejected',
  DECISION_IMPLEMENTED = 'decision_implemented',
  DECISION_OUTCOME_RECORDED = 'decision_outcome_recorded',
  INSIGHT_GENERATED = 'insight_generated',
  INSIGHT_ACKNOWLEDGED = 'insight_acknowledged',
  INSIGHT_ACTIONED = 'insight_actioned',
  INSIGHT_RESOLVED = 'insight_resolved',
  INSIGHT_DISMISSED = 'insight_dismissed',
  SIMULATION_STARTED = 'simulation_started',
  SIMULATION_COMPLETED = 'simulation_completed',
  OPTIMIZATION_STARTED = 'optimization_started',
  OPTIMIZATION_COMPLETED = 'optimization_completed',
  SIGNAL_EMITTED = 'signal_emitted',
  SIGNAL_CORRELATED = 'signal_correlated',
  SIGNAL_ROUTED = 'signal_routed',
  SIGNAL_ACTED_UPON = 'signal_acted_upon',
  MODEL_DEPLOYED = 'model_deployed',
  MODEL_UNDEPLOYED = 'model_undeployed',
  MODEL_RETRAINED = 'model_retrained',
  THRESHOLD_CONFIGURED = 'threshold_configured',
  RULE_CREATED = 'rule_created',
  RULE_UPDATED = 'rule_updated',
  RULE_TRIGGERED = 'rule_triggered',
  PERMISSION_GRANTED = 'permission_granted',
  PERMISSION_REVOKED = 'permission_revoked',
  DATA_ACCESSED = 'data_accessed',
  EXPORT_PERFORMED = 'export_performed',
  CONFIGURATION_CHANGED = 'configuration_changed',
  ERROR_OCCURRED = 'error_occurred',
  CUSTOM = 'custom',
}

export enum AuditSeverity {
  DEBUG = 'debug',
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

export interface AuditContext {
  userId?: string;
  userRole?: string;
  sessionId?: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
  correlationId?: string;
  traceId?: string;
  spanId?: string;
  module?: string;
  feature?: string;
  action?: string;
}

export interface AuditMetadata {
  resourceType?: string;
  resourceId?: string;
  oldValues?: Record<string, any>;
  newValues?: Record<string, any>;
  changedFields?: string[];
  queryParams?: Record<string, any>;
  responseStatus?: number;
  executionTimeMs?: number;
  tokensUsed?: number;
  cost?: number;
  modelVersion?: string;
  dataQualityScore?: number;
  confidenceScore?: number;
  affectedEntities?: Array<{ type: string; id: string; impact: string }>;
  businessImpact?: {
    financial?: number;
    operational?: string;
    risk?: string;
    compliance?: string;
  };
  tags?: string[];
  custom?: Record<string, any>;
}

@Entity('ai_decision_audit_logs')
@Index(['organization_id', 'event_type'])
@Index(['organization_id', 'created_at'])
@Index(['organization_id', 'user_id'])
@Index(['organization_id', 'resource_type', 'resource_id'])
@Index(['organization_id', 'correlation_id'])
@Index(['event_type', 'created_at'])
@Index(['severity', 'created_at'])
export class DecisionAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    name: 'event_type',
    type: 'enum',
    enum: AuditEventType,
  })
  event_type: AuditEventType;

  @Column({
    name: 'severity',
    type: 'enum',
    enum: AuditSeverity,
    default: AuditSeverity.INFO,
  })
  severity: AuditSeverity;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  user_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'title', length: 500 })
  title: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'context', type: 'jsonb', nullable: true })
  context: AuditContext;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: AuditMetadata;

  @Column({ name: 'correlation_id', type: 'uuid', nullable: true })
  correlation_id: string;

  @Column({ name: 'resource_type', length: 100, nullable: true })
  resource_type: string;

  @Column({ name: 'resource_id', type: 'uuid', nullable: true })
  resource_id: string;

  @Column({ name: 'tags', type: 'text', array: true, default: [] })
  tags: string[];

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}