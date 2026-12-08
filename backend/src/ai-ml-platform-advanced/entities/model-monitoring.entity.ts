import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, ManyToOne, JoinColumn } from 'typeorm';

export enum MonitoringType {
  DATA_DRIFT = 'data_drift',
  CONCEPT_DRIFT = 'concept_drift',
  PREDICTION_DRIFT = 'prediction_drift',
  PERFORMANCE_DEGRADATION = 'performance_degradation',
  DATA_QUALITY = 'data_quality',
  FEATURE_DRIFT = 'feature_drift',
  TARGET_DRIFT = 'target_drift',
  LABEL_DRIFT = 'label_drift',
  CUSTOM = 'custom',
}

export enum MonitoringStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  ERROR = 'error',
  DEGRADED = 'degraded',
}

export enum DriftDetectionMethod {
  KS_TEST = 'ks_test',
  CHI_SQUARE = 'chi_square',
  PSI = 'psi',
  KL_DIVERGENCE = 'kl_divergence',
  JS_DIVERGENCE = 'js_divergence',
  WASSERSTEIN = 'wasserstein',
  MANN_WHITNEY = 'mann_whitney',
  ADWIN = 'adwin',
  DDM = 'ddm',
  EDDM = 'eddm',
  HDDM_A = 'hddm_a',
  HDDM_W = 'hddm_w',
  PAGE_HINKLEY = 'page_hinkley',
  CUSUM = 'cusum',
  EWMA = 'ewma',
  Z_SCORE = 'z_score',
  ISOLATION_FOREST = 'isolation_forest',
  AUTOENCODER = 'autoencoder',
  CUSTOM = 'custom',
}

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
}

@Entity('model_monitoring_jobs')
@Index(['modelId', 'modelVersionId', 'status'])
@Index(['monitoringType', 'status'])
@Index(['status', 'nextRunAt'])
export class ModelMonitoringJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  modelId: string;

  @Column({ type: 'uuid', nullable: true })
  modelVersionId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: MonitoringType,
  })
  monitoringType: MonitoringType;

  @Column({
    type: 'enum',
    enum: MonitoringStatus,
    default: MonitoringStatus.ACTIVE,
  })
  status: MonitoringStatus;

  @Column({ type: 'jsonb' })
  schedule: {
    cronExpression?: string;
    intervalMs?: number;
    timezone: string;
    startDate?: Date;
    endDate?: Date;
  };

  @Column({ type: 'jsonb' })
  dataSource: {
    reference: {
      type: 'TRAINING' | 'VALIDATION' | 'TEST' | 'CUSTOM_WINDOW' | 'DATASET_VERSION';
      datasetVersionId?: string;
      startDate?: Date;
      endDate?: Date;
      query?: string;
      sampleSize?: number;
      samplingStrategy?: 'random' | 'stratified' | 'systematic';
    };
    current: {
      type: 'LIVE' | 'RECENT_WINDOW' | 'CUSTOM_WINDOW' | 'DATASET_VERSION';
      datasetVersionId?: string;
      windowSize?: string;
      query?: string;
      sampleSize?: number;
      samplingStrategy?: 'random' | 'stratified' | 'systematic';
    };
    predictionLogs?: {
      source: 'KAFKA' | 'KINESIS' | 'PUBSUB' | 'DATABASE' | 'FILE' | 'API';
      config: Record<string, any>;
      predictionColumn: string;
      timestampColumn: string;
      actualColumn?: string;
    };
  };

  @Column({ type: 'jsonb' })
  features: Array<{
    name: string;
    type: 'NUMERICAL' | 'CATEGORICAL' | 'TEXT' | 'IMAGE' | 'EMBEDDING' | 'STRUCTURED';
    driftMethods: DriftDetectionMethod[];
    thresholds: Record<DriftDetectionMethod, number>;
    enabled: boolean;
    weight?: number;
    customConfig?: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  target: {
    name: string;
    type: 'NUMERICAL' | 'CATEGORICAL';
    driftMethods: DriftDetectionMethod[];
    thresholds: Record<DriftDetectionMethod, number>;
  };

  @Column({ type: 'jsonb', nullable: true })
  performanceMetrics: Array<{
    name: string;
    type: 'CLASSIFICATION' | 'REGRESSION' | 'RANKING' | 'CUSTOM';
    referenceValue: number;
    threshold: number;
    direction: 'decrease' | 'increase' | 'both';
    windowSize?: string;
    customCode?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  dataQualityChecks: Array<{
    name: string;
    type: 'COMPLETENESS' | 'VALIDITY' | 'CONSISTENCY' | 'ACCURACY' | 'TIMELINESS' | 'UNIQUENESS' | 'CUSTOM';
    column?: string;
    condition: string;
    threshold: number;
    severity: AlertSeverity;
    customCode?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  segmentation: {
    enabled: boolean;
    segmentColumns: string[];
    maxSegments: number;
    minSegmentSize: number;
    analyzeSegmentsSeparately: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  alerting: {
    enabled: boolean;
    channels: Array<{
      type: 'EMAIL' | 'SLACK' | 'PAGERDUTY' | 'WEBHOOK' | 'TEAMS' | 'OPSGENIE' | 'CUSTOM';
      config: Record<string, any>;
      severityFilter: AlertSeverity[];
    }>;
    aggregation: {
      enabled: boolean;
      windowMs: number;
      maxAlertsPerWindow: number;
      groupBy: string[];
    };
    suppression: {
      enabled: boolean;
      rules: Array<{
        condition: string;
        durationMs: number;
      }>;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  currentResults: {
    overallStatus: 'HEALTHY' | 'WARNING' | 'CRITICAL' | 'UNKNOWN';
    driftScore: number;
    dataQualityScore: number;
    performanceScore: number;
    featureDrifts: Array<{
      featureName: string;
      method: DriftDetectionMethod;
      score: number;
      threshold: number;
      status: 'HEALTHY' | 'WARNING' | 'CRITICAL';
      details: Record<string, any>;
    }>;
    targetDrift?: {
      method: DriftDetectionMethod;
      score: number;
      threshold: number;
      status: 'HEALTHY' | 'WARNING' | 'CRITICAL';
      details: Record<string, any>;
    };
    performanceMetrics: Array<{
      metricName: string;
      currentValue: number;
      referenceValue: number;
      threshold: number;
      status: 'HEALTHY' | 'WARNING' | 'CRITICAL';
      trend: 'IMPROVING' | 'STABLE' | 'DEGRADING';
    }>;
    dataQualityIssues: Array<{
      checkName: string;
      type: string;
      severity: AlertSeverity;
      affectedRows: number;
      totalRows: number;
      details: Record<string, any>;
    }>;
    segmentResults?: Record<string, any>;
    computedAt: Date;
    nextRunAt: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  historicalResults: Array<{
    computedAt: Date;
    overallStatus: string;
    driftScore: number;
    dataQualityScore: number;
    performanceScore: number;
  }>;

  @Column({ type: 'timestamp', nullable: true })
  lastRunAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  nextRunAt: Date;

  @Column({ type: 'int', default: 0 })
  runCount: number;

  @Column({ type: 'int', default: 0 })
  alertCount: number;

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

@Entity('model_monitoring_alerts')
@Index(['monitoringJobId', 'severity', 'status'])
@Index(['modelId', 'createdAt'])
@Index(['alertType', 'status'])
export class ModelMonitoringAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  monitoringJobId: string;

  @ManyToOne(() => ModelMonitoringJob, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'monitoring_job_id' })
  monitoringJob: ModelMonitoringJob;

  @Column({ type: 'uuid' })
  modelId: string;

  @Column({ length: 50 })
  alertType: string;

  @Column({
    type: 'enum',
    enum: AlertSeverity,
  })
  severity: AlertSeverity;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'jsonb' })
  details: {
    featureName?: string;
    method?: DriftDetectionMethod;
    score?: number;
    threshold?: number;
    currentValue?: number;
    referenceValue?: number;
    segment?: Record<string, any>;
    trend?: string;
    affectedRows?: number;
    totalRows?: number;
  };

  @Column({ type: 'varchar', length: 20, default: 'firing' })
  status: 'firing' | 'acknowledged' | 'resolved' | 'suppressed';

  @Column({ type: 'uuid', nullable: true })
  acknowledgedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  resolvedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'text', nullable: true })
  resolutionNotes: string;

  @Column({ type: 'timestamp' })
  firedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @CreateDateColumn()
  createdAt: Date;
}