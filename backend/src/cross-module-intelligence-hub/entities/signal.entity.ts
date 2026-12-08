import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum SignalType {
  METRIC_CHANGE = 'metric_change',
  THRESHOLD_BREACH = 'threshold_breach',
  ANOMALY_DETECTED = 'anomaly_detected',
  TREND_CHANGE = 'trend_change',
  CORRELATION_FOUND = 'correlation_found',
  PATTERN_MATCH = 'pattern_match',
  PREDICTION_UPDATE = 'prediction_update',
  RECOMMENDATION_GENERATED = 'recommendation_generated',
  RISK_IDENTIFIED = 'risk_identified',
  OPPORTUNITY_DETECTED = 'opportunity_detected',
  COMPLIANCE_VIOLATION = 'compliance_violation',
  PERFORMANCE_DEGRADATION = 'performance_degradation',
  DATA_QUALITY_ISSUE = 'data_quality_issue',
  SECURITY_EVENT = 'security_event',
  OPERATIONAL_EVENT = 'operational_event',
  BUSINESS_EVENT = 'business_event',
  CUSTOM = 'custom',
}

export enum SignalSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum SignalStatus {
  NEW = 'new',
  ACKNOWLEDGED = 'acknowledged',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
  FALSE_POSITIVE = 'false_positive',
}

export enum SignalSource {
  MODULE = 'module',
  EVENT_STREAM = 'event_stream',
  ML_MODEL = 'ml_model',
  RULE_ENGINE = 'rule_engine',
  CORRELATION_ENGINE = 'correlation_engine',
  EXTERNAL = 'external',
  USER = 'user',
  SCHEDULED_JOB = 'scheduled_job',
}

@Entity('signals')
@Index(['organizationId', 'status'])
@Index(['type', 'severity'])
@Index(['source', 'sourceId'])
@Index(['entityType', 'entityId'])
@Index(['createdAt', 'status'])
@Index(['tags'])
@Index(['correlationId'])
export class Signal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({
    type: 'enum',
    enum: SignalType,
  })
  type: SignalType;

  @Column({
    type: 'enum',
    enum: SignalSeverity,
    default: SignalSeverity.MEDIUM,
  })
  severity: SignalSeverity;

  @Column({
    type: 'enum',
    enum: SignalStatus,
    default: SignalStatus.NEW,
  })
  status: SignalStatus;

  @Column({
    type: 'enum',
    enum: SignalSource,
  })
  source: SignalSource;

  @Column({ length: 255 })
  sourceId: string;

  @Column({ length: 255, nullable: true })
  sourceModule: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  summary: {
    keyPoint: string;
    impact: string;
    confidence: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  context: {
    entityType?: string;
    entityId?: string;
    relatedEntities: Array<{
      type: string;
      id: string;
      name?: string;
      relationship: string;
    }>;
    timeRange: {
      start: Date;
      end: Date;
    };
    metrics: Record<string, number>;
    dimensions: Record<string, string>;
  };

  @Column({ type: 'jsonb', nullable: true })
  data: {
    rawValue?: any;
    expectedValue?: any;
    threshold?: any;
    deviation?: number;
    trend?: 'increasing' | 'decreasing' | 'stable' | 'volatile';
    pattern?: string;
    correlationId?: string;
    modelId?: string;
    ruleId?: string;
  };

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'jsonb', default: [] })
  categories: string[];

  @Column({ type: 'jsonb', nullable: true })
  attribution: {
    generatedBy: string;
    modelId?: string;
    modelVersion?: string;
    ruleId?: string;
    correlationRuleId?: string;
    userId?: string;
    externalSource?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  enrichment: {
    relatedSignals: string[];
    knowledgeGraphPaths: Array<{
      path: string[];
      score: number;
    }>;
    similarHistoricalSignals: Array<{
      signalId: string;
      similarity: number;
      outcome: string;
    }>;
    recommendedActions: Array<{
      action: string;
      description: string;
      priority: 'low' | 'medium' | 'high' | 'critical';
      estimatedEffort: 'low' | 'medium' | 'high';
      automated: boolean;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  actions: Array<{
    id: string;
    type: 'NOTIFICATION' | 'WORKFLOW' | 'API_CALL' | 'TASK' | 'INCIDENT' | 'CHANGE_REQUEST' | 'CUSTOM';
    config: Record<string, any>;
    status: 'pending' | 'in_progress' | 'completed' | 'failed' | 'cancelled';
    result?: any;
    executedAt?: Date;
    executedBy?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  lifecycle: {
    acknowledgedBy?: string;
    acknowledgedAt?: Date;
    investigatedBy?: string;
    investigatedAt?: Date;
    resolvedBy?: string;
    resolvedAt?: Date;
    resolutionNotes?: string;
    suppressedBy?: string;
    suppressedAt?: Date;
    suppressionReason?: string;
    snoozedUntil?: Date;
    snoozedBy?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  feedback: Array<{
    userId: string;
    rating: number;
    comment: string;
    timestamp: Date;
  }>;

  @Column({ type: 'uuid', nullable: true })
  correlationId: string;

  @Column({ type: 'uuid', nullable: true })
  parentSignalId: string;

  @Column({ type: 'int', default: 0 })
  childSignalCount: number;

  @Column({ type: 'int', default: 0 })
  viewCount: number;

  @Column({ type: 'int', default: 0 })
  shareCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('signal_rules')
@Index(['organizationId', 'isActive'])
@Index(['signalType', 'isActive'])
export class SignalRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: SignalType,
  })
  signalType: SignalType;

  @Column({ type: 'jsonb' })
  condition: {
    query: string;
    queryLanguage: 'SQL' | 'JAVASCRIPT' | 'JMESPATH' | 'DROOLS' | 'CEL' | 'CUSTOM';
    parameters: Record<string, {
      type: string;
      default: any;
      required: boolean;
      description?: string;
    }>;
    thresholds: Record<string, {
      warning: number;
      critical: number;
      operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq';
    }>;
    window: string;
    groupBy?: string[];
    aggregation?: 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX' | 'RATE' | 'PERCENTILE';
  };

  @Column({ type: 'jsonb' })
  signalTemplate: {
    titleTemplate: string;
    descriptionTemplate: string;
    severityRules: Array<{
      condition: string;
      severity: SignalSeverity;
    }>;
    defaultTags: string[];
    defaultCategories: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  enrichment: {
    knowledgeGraphLookup: boolean;
    historicalComparison: boolean;
    similarSignals: boolean;
    recommendedActions: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  suppression: {
    enabled: boolean;
    rules: Array<{
      condition: string;
      durationMs: number;
      reason: string;
    }>;
    deduplicationWindowMs: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  routing: {
    defaultChannels: Array<{
      type: string;
      config: Record<string, any>;
      severityFilter: SignalSeverity[];
    }>;
    escalationRules: Array<{
      condition: string;
      delayMs: number;
      channels: Array<{
        type: string;
        config: Record<string, any>;
      }>;
    }>;
  };

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}