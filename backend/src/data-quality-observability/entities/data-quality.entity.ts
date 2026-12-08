import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

export enum DataAssetType {
  TABLE = 'table',
  VIEW = 'view',
  STREAM = 'stream',
  FILE = 'file',
  API = 'api',
  MODEL = 'model',
  FEATURE_STORE = 'feature_store',
  DATA_LAKE = 'data_lake',
  DATA_WAREHOUSE = 'data_warehouse',
}

export enum DataQualityDimension {
  COMPLETENESS = 'completeness',
  UNIQUENESS = 'uniqueness',
  VALIDITY = 'validity',
  CONSISTENCY = 'consistency',
  TIMELINESS = 'timeliness',
  ACCURACY = 'accuracy',
  INTEGRITY = 'integrity',
}

export enum CheckStatus {
  PASSED = 'passed',
  FAILED = 'failed',
  WARNING = 'warning',
  SKIPPED = 'skipped',
  ERROR = 'error',
}

export enum RuleType {
  SQL = 'sql',
  PYTHON = 'python',
  REGEX = 'regex',
  THRESHOLD = 'threshold',
  STATISTICAL = 'statistical',
  ML_BASED = 'ml_based',
  CUSTOM = 'custom',
}

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
}

export enum LineageDirection {
  UPSTREAM = 'upstream',
  DOWNSTREAM = 'downstream',
  BOTH = 'both',
}

@Entity('dqo_data_assets')
@Index(['name'], { unique: true })
@Index(['type', 'status'])
@Index(['connectionId'])
export class DataAssetEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DataAssetType,
  })
  type: DataAssetType;

  @Column({ length: 100 })
  connectionId: string;

  @Column({ length: 255 })
  schemaName: string;

  @Column({ length: 255 })
  objectName: string;

  @Column({ type: 'jsonb', nullable: true })
  columns: Array<{
    name: string;
    type: string;
    nullable: boolean;
    primaryKey: boolean;
    description?: string;
    pii: boolean;
    tags?: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    team?: string;
    tags?: string[];
    domain?: string;
    classification?: 'public' | 'internal' | 'confidential' | 'restricted';
    complianceLabels?: string[];
    refreshFrequency?: string;
    retentionDays?: number;
    documentationUrl?: string;
    businessGlossaryTerms?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    rowCount?: number;
    sizeBytes?: number;
    lastRefreshedAt?: Date;
    lastAnalyzedAt?: Date;
    columnStats?: Record<string, {
      nullCount: number;
      distinctCount: number;
      minValue?: any;
      maxValue?: any;
      meanValue?: number;
      stdDev?: number;
      topValues?: Array<{ value: any; count: number }>;
    }>;
  };

  @Column({ nullable: true })
  lastProfiledAt: Date;

  @Column({ nullable: true })
  lastQualityCheckAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @OneToMany(() => QualityRuleEntity, (rule) => rule.dataAsset)
  rules: QualityRuleEntity[];

  @OneToMany(() => QualityCheckResultEntity, (result) => result.dataAsset)
  checkResults: QualityCheckResultEntity[];

  @OneToMany(() => DataLineageEntity, (lineage) => lineage.sourceAsset)
  downstreamLineage: DataLineageEntity[];

  @OneToMany(() => DataLineageEntity, (lineage) => lineage.targetAsset)
  upstreamLineage: DataLineageEntity[];

  @OneToMany(() => DataQualityIncidentEntity, (incident) => incident.dataAsset)
  incidents: DataQualityIncidentEntity[];
}

@Entity('dqo_quality_rules')
@Index(['dataAssetId', 'name'], { unique: true })
@Index(['dataAssetId', 'dimension'])
@Index(['status'])
export class QualityRuleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'dataAssetId' })
  dataAssetId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DataQualityDimension,
  })
  dimension: DataQualityDimension;

  @Column({
    type: 'enum',
    enum: RuleType,
    default: RuleType.SQL,
  })
  ruleType: RuleType;

  @Column({ type: 'text' })
  ruleDefinition: string; // SQL query, Python code, regex pattern, etc;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  thresholds: {
    warning?: number;
    critical?: number;
    operator?: 'lt' | 'lte' | 'gt' | 'gte' | 'eq' | 'neq';
  };

  @Column({
    type: 'enum',
    enum: ['active', 'inactive', 'draft', 'deprecated'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  schedule: {
    frequency: string; // cron expression
    timezone?: string;
    enabled: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    team?: string;
    tags?: string[];
    createdBy?: string;
    documentationUrl?: string;
    businessContext?: string;
    severity?: 'low' | 'medium' | 'high' | 'critical';
  };

  @Column({ nullable: true })
  lastRunAt: Date;

  @Column({ nullable: true })
  lastPassedAt: Date;

  @Column({ nullable: true })
  lastFailedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    totalRuns?: number;
    passedRuns?: number;
    failedRuns?: number;
    avgExecutionTimeMs?: number;
    passRate?: number;
    lastRunAt?: Date;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => DataAssetEntity, (asset) => asset.rules, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dataAssetId' })
  dataAsset: DataAssetEntity;

  @OneToMany(() => QualityCheckResultEntity, (result) => result.rule)
  checkResults: QualityCheckResultEntity[];
}

@Entity('dqo_quality_check_results')
@Index(['dataAssetId', 'ruleId'])
@Index(['dataAssetId', 'executedAt'])
@Index(['ruleId', 'executedAt'])
@Index(['status', 'executedAt'])
export class QualityCheckResultEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'dataAssetId' })
  dataAssetId: string;

  @Column({ name: 'ruleId' })
  ruleId: string;

  @Column({
    type: 'enum',
    enum: CheckStatus,
  })
  status: CheckStatus;

  @Column({ type: 'jsonb', nullable: true })
  result: {
    value: number;
    threshold?: number;
    operator?: string;
    details?: Record<string, any>;
    sampleData?: any[];
    rowCount?: number;
    failedRowCount?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  execution: {
    startedAt: Date;
    completedAt: Date;
    durationMs: number;
    error?: string;
    executedBy: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    batchId?: string;
    correlationId?: string;
    triggeredBy?: 'scheduled' | 'manual' | 'api' | 'webhook';
  };

  @Column({ name: 'executedAt' })
  executedAt: Date;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  // Relations
  @ManyToOne(() => DataAssetEntity, (asset) => asset.checkResults, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dataAssetId' })
  dataAsset: DataAssetEntity;

  @ManyToOne(() => QualityRuleEntity, (rule) => rule.checkResults, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ruleId' })
  rule: QualityRuleEntity;
}

@Entity('dqo_data_lineage')
@Index(['sourceAssetId', 'targetAssetId'], { unique: true })
@Index(['sourceAssetId'])
@Index(['targetAssetId'])
export class DataLineageEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'sourceAssetId' })
  sourceAssetId: string;

  @Column({ name: 'targetAssetId' })
  targetAssetId: string;

  @Column({ length: 100 })
  relationshipType: string; // 'transforms_to', 'derives_from', 'copies_to', 'joins_with'

  @Column({ type: 'jsonb', nullable: true })
  transformation: {
    type: 'sql' | 'python' | 'dbt' | 'spark' | 'airflow' | 'custom';
    logic: string;
    tool?: string;
    version?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  columnMapping: Array<{
    sourceColumn: string;
    targetColumn: string;
    transformation?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    discoveredBy?: 'manual' | 'automated' | 'dbt' | 'sql_analysis' | 'log_analysis';
    confidence?: number; // 0-1
    lastVerifiedAt?: Date;
    tags?: string[];
    businessContext?: string;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => DataAssetEntity, (asset) => asset.downstreamLineage, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sourceAssetId' })
  sourceAsset: DataAssetEntity;

  @ManyToOne(() => DataAssetEntity, (asset) => asset.upstreamLineage, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'targetAssetId' })
  targetAsset: DataAssetEntity;
}

@Entity('dqo_data_quality_incidents')
@Index(['dataAssetId', 'status'])
@Index(['dataAssetId', 'detectedAt'])
@Index(['severity', 'status'])
export class DataQualityIncidentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'dataAssetId' })
  dataAssetId: string;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['data_freshness', 'schema_change', 'anomaly', 'rule_violation', 'pipeline_failure', 'access_issue', 'completeness_drop', 'accuracy_issue'],
  })
  type: string;

  @Column({
    type: 'enum',
    enum: ['info', 'warning', 'critical'],
    default: 'warning',
  })
  severity: string;

  @Column({
    type: 'enum',
    enum: ['open', 'investigating', 'resolved', 'closed', 'false_positive'],
    default: 'open',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  detection: {
    method: 'scheduled_check' | 'anomaly_detection' | 'manual_report' | 'downstream_impact' | 'schema_monitoring';
    ruleId?: string;
    checkResultId?: string;
    anomalyScore?: number;
    detectedAt: Date;
    detectedBy: string;
  }

  @Column({ type: 'jsonb', nullable: true })
  impact: {
    affectedAssets: string[];
    downstreamSystems: string[];
    businessImpact: string;
    estimatedDataLoss?: number;
    affectedRows?: number;
  }

  @Column({ type: 'jsonb', nullable: true })
  rootCause: {
    category: string;
    description: string;
    evidence: string[];
    confidence: number;
  }

  @Column({ type: 'jsonb', nullable: true })
  resolution: {
    action: string;
    resolvedBy: string;
    resolvedAt: Date;
    verificationMethod: string;
    preventiveMeasures: string[];
  }

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    assignedTo?: string;
    dueDate?: Date;
    slaBreachAt?: Date;
    relatedIncidents?: string[];
  }

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => DataAssetEntity, (asset) => asset.incidents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dataAssetId' })
  dataAsset: DataAssetEntity;
}

@Entity('dqo_anomaly_detection_models')
@Index(['dataAssetId', 'metric'])
@Index(['status'])
export class AnomalyDetectionModelEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'dataAssetId' })
  dataAssetId: string;

  @Column({ length: 100 })
  metric: string;

  @Column({
    type: 'enum',
    enum: ['isolation_forest', 'lstm', 'arima', 'prophet', 'statistical', 'custom'],
  })
  modelType: string;

  @Column({
    type: 'enum',
    enum: ['training', 'validated', 'deployed', 'deprecated', 'failed'],
    default: 'training',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    lookbackWindow: string;
    predictionHorizon: string;
    sensitivity: number;
    seasonality?: string[];
    hyperparameters: Record<string, any>;
  }

  @Column({ type: 'jsonb', nullable: true })
  training: {
    datasetSize: number;
    trainTestSplit: number;
    trainingDurationMs: number;
    startedAt: Date;
    completedAt?: Date;
    error?: string;
  }

  @Column({ type: 'jsonb', nullable: true })
  performance: {
    mae?: number;
    mse?: number;
    rmse?: number;
    mape?: number;
    precision?: number;
    recall?: number;
    f1Score?: number;
    falsePositiveRate?: number;
  }

  @Column({ nullable: true })
  deployedAt: Date;

  @Column({ nullable: true })
  lastRetrainedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    createdBy?: string;
    version?: string;
    tags?: string[];
    documentationUrl?: string;
  }

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;
}

@Entity('dqo_data_contracts')
@Index(['producerAssetId', 'consumerAssetId'], { unique: true })
@Index(['status'])
export class DataContractEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'producerAssetId' })
  producerAssetId: string;

  @Column({ name: 'consumerAssetId' })
  consumerAssetId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  schema: {
    fields: Array<{
      name: string;
      type: string;
      nullable: boolean;
      description?: string;
      constraints?: string[];
    }>;
    version: string;
  }

  @Column({ type: 'jsonb', nullable: true })
  sla: {
    freshness: string; // e.g., '1h', '24h'
    availability: number; // 0-1
    latencyMs?: number;
    completenessThreshold?: number;
  }

  @Column({
    type: 'enum',
    enum: ['draft', 'active', 'deprecated', 'violated'],
    default: 'draft',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    producerTeam?: string;
    consumerTeam?: string;
    businessContext?: string;
    tags?: string[];
    documentationUrl?: string;
  }

  @Column({ nullable: true })
  validFrom: Date;

  @Column({ nullable: true })
  validUntil: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;
}

@Entity('dqo_quality_dashboards')
@Index(['name'])
@Index(['owner'])
export class QualityDashboardEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  layout: Array<{
    id: string;
    type: 'metric_card' | 'chart' | 'table' | 'heatmap' | 'lineage_graph' | 'incident_list';
    title: string;
    position: { x: number; y: number; w: number; h: number };
    config: Record<string, any>;
    dataAssetIds?: string[];
    ruleIds?: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  filters: {
    timeRange?: string;
    environments?: string[];
    domains?: string[];
    teams?: string[];
    severities?: string[];
  }

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    team?: string;
    tags?: string[];
    isPublic?: boolean;
    refreshIntervalSeconds?: number;
  }

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;
}