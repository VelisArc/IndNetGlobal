import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum CorrelationRuleType {
  TEMPORAL = 'temporal',
  CAUSAL = 'causal',
  ENTITY_BASED = 'entity_based',
  STATISTICAL = 'statistical',
  ML_BASED = 'ml_based',
  RULE_BASED = 'rule_based',
  GRAPH_BASED = 'graph_based',
}

export enum CorrelationRuleStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  ERROR = 'error',
}

export enum DataSourceType {
  MODULE = 'module',
  EVENT_STREAM = 'event_stream',
  DATABASE = 'database',
  API = 'api',
  FILE = 'file',
  CACHE = 'cache',
}

@Entity('correlation_rules')
@Index(['name', 'organizationId'], { unique: true })
@Index(['type', 'status'])
@Index(['status', 'nextRunAt'])
export class CorrelationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({
    type: 'enum',
    enum: CorrelationRuleType,
  })
  type: CorrelationRuleType;

  @Column({
    type: 'enum',
    enum: CorrelationRuleStatus,
    default: CorrelationRuleStatus.DRAFT,
  })
  status: CorrelationRuleStatus;

  @Column({ type: 'jsonb' })
  sources: Array<{
    id: string;
    name: string;
    type: DataSourceType;
    module?: string;
    eventStream?: string;
    database?: {
      connectionId: string;
      schema: string;
      table: string;
    };
    api?: {
      endpoint: string;
      method: string;
      headers?: Record<string, string>;
    };
    file?: {
      path: string;
      format: string;
    };
    cache?: {
      key: string;
      ttl: number;
    };
    fields: Array<{
      name: string;
      type: string;
      isKey: boolean;
      isTimestamp: boolean;
      description?: string;
    }>;
    filters?: Record<string, any>;
    sampling?: {
      rate: number;
      strategy: 'random' | 'systematic' | 'stratified';
    };
  }>;

  @Column({ type: 'jsonb' })
  correlationLogic: {
    // Temporal correlation
    temporal?: {
      timeWindow: string;
      joinKeys: string[];
      timestampFields: string[];
      maxLag?: string;
      aggregation?: 'NONE' | 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX' | 'FIRST' | 'LAST';
    };

    // Causal correlation
    causal?: {
      treatmentVariable: string;
      outcomeVariable: string;
      confounders: string[];
      method: 'PROPENSITY_SCORE' | 'INVERSE_PROBABILITY' | 'DOUBLE_ML' | 'SYNTHETIC_CONTROL' | 'DIFF_IN_DIFF' | 'IV' | 'RDD' | 'CUSTOM';
      customCode?: string;
    };

    // Entity-based correlation
    entityBased?: {
      entityType: string;
      entityIdFields: string[];
      relationshipTypes: string[];
      maxHops: number;
      direction: 'INCOMING' | 'OUTGOING' | 'BOTH';
    };

    // Statistical correlation
    statistical?: {
      method: 'PEARSON' | 'SPEARMAN' | 'KENDALL' | 'MIC' | 'DISTANCE_CORRELATION' | 'MUTUAL_INFORMATION' | 'HOEFFDING' | 'CUSTOM';
      threshold: number;
      minObservations: number;
      lagAnalysis?: {
        enabled: boolean;
        maxLag: number;
        step: number;
      };
      partialCorrelation?: {
        enabled: boolean;
        controlVariables: string[];
      };
    };

    // ML-based correlation
    mlBased?: {
      modelId: string;
      modelVersionId?: string;
      featureColumns: string[];
      targetColumn: string;
      predictionThreshold: number;
      explanationMethod?: string;
    };

    // Rule-based correlation
    ruleBased?: {
      rules: Array<{
        id: string;
        name: string;
        condition: string;
        conditionLanguage: 'SQL' | 'JAVASCRIPT' | 'JMESPATH' | 'DROOLS' | 'CUSTOM';
        action: 'CORRELATE' | 'ALERT' | 'ENRICH' | 'TRANSFORM' | 'ROUTE';
        priority: number;
        enabled: boolean;
      }>;
      conflictResolution: 'FIRST_MATCH' | 'HIGHEST_PRIORITY' | 'ALL_MATCH' | 'WEIGHTED';
    };

    // Graph-based correlation
    graphBased?: {
      graphId: string;
      traversalType: 'BFS' | 'DFS' | 'SHORTEST_PATH' | 'PAGERANK' | 'COMMUNITY_DETECTION' | 'NODE_EMBEDDING' | 'LINK_PREDICTION';
      startNodes: string[];
      maxDepth: number;
      filters?: Record<string, any>;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  output: {
    targetType: 'EVENT_STREAM' | 'DATABASE' | 'API' | 'CACHE' | 'KNOWLEDGE_GRAPH' | 'ALERT' | 'REPORT';
    targetConfig: Record<string, any>;
    outputSchema: Record<string, any>;
    transformation?: {
      type: 'SQL' | 'JAVASCRIPT' | 'JMESPATH' | 'TEMPLATE' | 'CUSTOM';
      code: string;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  schedule: {
    cronExpression?: string;
    intervalMs?: number;
    timezone: string;
    startDate?: Date;
    endDate?: Date;
    catchUp: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  qualityChecks: {
    completenessThreshold: number;
    timelinessThresholdMs: number;
    consistencyChecks: Array<{
      name: string;
      query: string;
      threshold: number;
    }>;
    anomalyDetection: {
      enabled: boolean;
      method: string;
      sensitivity: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  alerting: {
    enabled: boolean;
    conditions: Array<{
      metric: string;
      operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq';
      threshold: number;
      severity: 'info' | 'warning' | 'critical';
    }>;
    channels: Array<{
      type: string;
      config: Record<string, any>;
    }>;
    deduplicationWindowMs: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  currentStats: {
    lastRunAt?: Date;
    nextRunAt?: Date;
    recordsProcessed: number;
    correlationsFound: number;
    alertsGenerated: number;
    avgProcessingTimeMs: number;
    errorRate: number;
    dataFreshnessMs: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  historicalStats: Array<{
    date: Date;
    recordsProcessed: number;
    correlationsFound: number;
    alertsGenerated: number;
    avgProcessingTimeMs: number;
    errorRate: number;
  }>;

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @Column({ type: 'jsonb', nullable: true })
  lastErrorDetails: Record<string, any>;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('correlation_results')
@Index(['ruleId', 'createdAt'])
@Index(['entityType', 'entityId', 'createdAt'])
@Index(['correlationType', 'strength'])
export class CorrelationResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  ruleId: string;

  @Column({
    type: 'enum',
    enum: CorrelationRuleType,
  })
  correlationType: CorrelationRuleType;

  @Column({ type: 'decimal', precision: 5, scale: 4 })
  strength: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, nullable: true })
  confidence: number;

  @Column({ type: 'jsonb' })
  sourceRecords: Array<{
    sourceId: string;
    recordId: string;
    keyValues: Record<string, any>;
    timestamp: Date;
  }>;

  @Column({ type: 'jsonb' })
  correlatedData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    method: string;
    parameters: Record<string, any>;
    computationTimeMs: number;
    dataQualityScore: number;
    sampleSize: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  evidence: {
    supportingFacts: Array<{
      fact: string;
      source: string;
      confidence: number;
    }>;
    contradictingFacts: Array<{
      fact: string;
      source: string;
      confidence: number;
    }>;
    assumptions: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  actions: Array<{
    type: 'ALERT' | 'ENRICH' | 'TRANSFORM' | 'ROUTE' | 'STORE' | 'CUSTOM';
    config: Record<string, any>;
    executed: boolean;
    executedAt?: Date;
    result?: any;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @CreateDateColumn()
  createdAt: Date;
}