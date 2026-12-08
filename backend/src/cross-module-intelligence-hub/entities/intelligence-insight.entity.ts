import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum InsightType {
  TREND = 'trend',
  ANOMALY = 'anomaly',
  PATTERN = 'pattern',
  CORRELATION = 'correlation',
  PREDICTION = 'prediction',
  RECOMMENDATION = 'recommendation',
  RISK = 'risk',
  OPPORTUNITY = 'opportunity',
  COMPLIANCE = 'compliance',
  PERFORMANCE = 'performance',
}

export enum InsightStatus {
  NEW = 'new',
  ACKNOWLEDGED = 'acknowledged',
  INVESTIGATING = 'investigating',
  VALIDATED = 'validated',
  REJECTED = 'rejected',
  ACTED_UPON = 'acted_upon',
  EXPIRED = 'expired',
}

export enum InsightSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum InsightSource {
  AUTOMATED = 'automated',
  MANUAL = 'manual',
  ML_MODEL = 'ml_model',
  RULE_ENGINE = 'rule_engine',
  EXTERNAL = 'external',
  USER_FEEDBACK = 'user_feedback',
}

@Entity('intelligence_insights')
@Index(['organizationId', 'status'])
@Index(['type', 'severity'])
@Index(['sourceModule', 'status'])
@Index(['entityType', 'entityId'])
@Index(['createdAt', 'status'])
@Index(['tags'])
export class IntelligenceInsight {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({
    type: 'enum',
    enum: InsightType,
  })
  type: InsightType;

  @Column({
    type: 'enum',
    enum: InsightStatus,
    default: InsightStatus.NEW,
  })
  status: InsightStatus;

  @Column({
    type: 'enum',
    enum: InsightSeverity,
    default: InsightSeverity.MEDIUM,
  })
  severity: InsightSeverity;

  @Column({
    type: 'enum',
    enum: InsightSource,
    default: InsightSource.AUTOMATED,
  })
  source: InsightSource;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  summary: {
    keyFinding: string;
    impact: string;
    urgency: string;
    confidence: number;
    supportingEvidence: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  context: {
    sourceModule?: string;
    sourceModules?: string[];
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
    filters: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  data: {
    metrics: Record<string, number>;
    trends: Array<{
      metric: string;
      direction: 'increasing' | 'decreasing' | 'stable' | 'volatile';
      magnitude: number;
      significance: number;
    }>;
    anomalies: Array<{
      metric: string;
      expectedValue: number;
      actualValue: number;
      deviation: number;
      timestamp: Date;
    }>;
    correlations: Array<{
      variables: string[];
      coefficient: number;
      pValue: number;
      type: 'positive' | 'negative' | 'spurious';
    }>;
    predictions: Array<{
      metric: string;
      predictedValue: number;
      confidenceInterval: [number, number];
      horizon: string;
      modelId?: string;
    }>;
    rawData?: any;
  };

  @Column({ type: 'jsonb', nullable: true })
  recommendations: Array<{
    id: string;
    action: string;
    description: string;
    priority: 'low' | 'medium' | 'high' | 'critical';
    effort: 'low' | 'medium' | 'high';
    impact: 'low' | 'medium' | 'high';
    estimatedROI?: number;
    owner?: string;
    dueDate?: Date;
    dependencies?: string[];
    risks?: string[];
  }>;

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
  validation: {
    validatedBy?: string;
    validatedAt?: Date;
    validationNotes?: string;
    accuracyScore?: number;
    feedback?: 'accurate' | 'partially_accurate' | 'inaccurate' | 'not_applicable';
    falsePositive?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  actions: Array<{
    id: string;
    type: 'NOTIFICATION' | 'WORKFLOW' | 'API_CALL' | 'TASK' | 'REPORT' | 'DASHBOARD' | 'CUSTOM';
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
    actedUponBy?: string;
    actedUponAt?: Date;
    expiredAt?: Date;
    snoozedUntil?: Date;
    snoozedBy?: string;
  };

  @Column({ type: 'int', default: 0 })
  viewCount: number;

  @Column({ type: 'int', default: 0 })
  shareCount: number;

  @Column({ type: 'jsonb', nullable: true })
  feedback: Array<{
    userId: string;
    rating: number;
    comment: string;
    timestamp: Date;
  }>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  relevanceScore: number;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @Column({ type: 'timestamptz', nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  acknowledgedBy: string;

  @Column({ type: 'timestamptz', nullable: true })
  actedUponAt: Date;

  @Column({ type: 'uuid', nullable: true })
  actedUponBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('insight_templates')
@Index(['organizationId', 'type'])
@Index(['isActive'])
export class InsightTemplate {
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
    enum: InsightType,
  })
  type: InsightType;

  @Column({ type: 'jsonb' })
  detectionLogic: {
    query: string;
    queryLanguage: 'SQL' | 'JAVASCRIPT' | 'JMESPATH' | 'DROOLS' | 'CUSTOM';
    parameters: Record<string, {
      type: string;
      default: any;
      required: boolean;
      description?: string;
    }>;
    thresholds: Record<string, number>;
    aggregationWindow: string;
    groupBy?: string[];
  };

  @Column({ type: 'jsonb' })
  outputTemplate: {
    titleTemplate: string;
    descriptionTemplate: string;
    summaryTemplate: string;
    recommendationTemplates: Array<{
      condition: string;
      actionTemplate: string;
      priorityTemplate: string;
    }>;
  };

  @Column({ type: 'jsonb', default: [] })
  defaultTags: string[];

  @Column({ type: 'jsonb', default: [] })
  defaultCategories: string[];

  @Column({ type: 'jsonb', nullable: true })
  defaultSeverityRules: Array<{
    condition: string;
    severity: InsightSeverity;
  }>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}