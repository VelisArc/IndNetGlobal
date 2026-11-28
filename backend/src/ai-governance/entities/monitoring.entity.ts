import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ModelRegistry } from './model-registry.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

export enum AlertType {
  DATA_DRIFT = 'data_drift',
  CONCEPT_DRIFT = 'concept_drift',
  PERFORMANCE_DEGRADATION = 'performance_degradation',
  LATENCY_SPIKE = 'latency_spike',
  ERROR_RATE_SPIKE = 'error_rate_spike',
  THROUGHPUT_DROP = 'throughput_drop',
  RESOURCE_EXHAUSTION = 'resource_exhaustion',
  PREDICTION_DISTRIBUTION_SHIFT = 'prediction_distribution_shift',
  FEATURE_DISTRIBUTION_SHIFT = 'feature_distribution_shift',
  TARGET_DISTRIBUTION_SHIFT = 'target_distribution_shift',
  MODEL_STALENESS = 'model_staleness',
  CUSTOM = 'custom',
}

export enum AlertStatus {
  OPEN = 'open',
  ACKNOWLEDGED = 'acknowledged',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
  FALSE_POSITIVE = 'false_positive',
}

@Entity('ai_governance_monitoring_alert')
@Index(['modelId', 'status'])
@Index(['modelId', 'alertType'])
@Index(['organizationId', 'severity', 'status'])
@Index(['createdAt'])
export class ModelMonitoringAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  modelId: string;

  @ManyToOne(() => ModelRegistry, (m) => m.alerts)
  @JoinColumn({ name: 'model_id' })
  model: ModelRegistry;

  @Column({ type: 'uuid', nullable: true })
  deploymentId: string;

  @Column({
    type: 'enum',
    enum: AlertType,
  })
  alertType: AlertType;

  @Column({
    type: 'enum',
    enum: AlertSeverity,
  })
  severity: AlertSeverity;

  @Column({
    type: 'enum',
    enum: AlertStatus,
    default: AlertStatus.OPEN,
  })
  status: AlertStatus;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  thresholds: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  currentValues: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  baselineValues: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  driftDetails: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  affectedFeatures: string[];

  @Column({ type: 'jsonb', nullable: true })
  affectedSegments: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  recommendedActions: string[];

  @Column({ type: 'jsonb', nullable: true })
  autoRemediationConfig: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  autoRemediationAttempted: boolean;

  @Column({ type: 'jsonb', nullable: true })
  autoRemediationResult: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  acknowledgedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  resolvedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'text', nullable: true })
  resolutionNotes: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export enum DriftDetectionMethod {
  KS_TEST = 'ks_test',
  CHI_SQUARE = 'chi_square',
  PSI = 'psi',
  WASSERSTEIN = 'wasserstein',
  JENSEN_SHANNON = 'jensen_shannon',
  HELLINGER = 'hellinger',
  KL_DIVERGENCE = 'kl_divergence',
  CUSTOM = 'custom',
}

export enum DriftType {
  DATA_DRIFT = 'data_drift',
  CONCEPT_DRIFT = 'concept_drift',
  PREDICTION_DRIFT = 'prediction_drift',
  FEATURE_DRIFT = 'feature_drift',
  TARGET_DRIFT = 'target_drift',
}

@Entity('ai_governance_drift_detection')
@Index(['modelId', 'driftType', 'createdAt'])
@Index(['modelId', 'driftDetected'])
export class DriftDetectionResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  modelId: string;

  @ManyToOne(() => ModelRegistry)
  @JoinColumn({ name: 'model_id' })
  model: ModelRegistry;

  @Column({ type: 'uuid', nullable: true })
  deploymentId: string;

  @Column({
    type: 'enum',
    enum: DriftType,
  })
  driftType: DriftType;

  @Column({
    type: 'enum',
    enum: DriftDetectionMethod,
  })
  method: DriftDetectionMethod;

  @Column({ length: 100, nullable: true })
  featureName: string;

  @Column({ length: 100, nullable: true })
  segmentKey: string;

  @Column({ type: 'jsonb', nullable: true })
  segmentFilters: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 6 })
  driftScore: number;

  @Column({ type: 'decimal', precision: 10, scale: 6 })
  threshold: number;

  @Column({ type: 'boolean' })
  driftDetected: boolean;

  @Column({ type: 'jsonb', nullable: true })
  referenceDistribution: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  currentDistribution: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  statisticalTestResult: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  visualizationData: Record<string, any>;

  @Column({ type: 'timestamp with time zone' })
  referenceWindowStart: Date;

  @Column({ type: 'timestamp with time zone' })
  referenceWindowEnd: Date;

  @Column({ type: 'timestamp with time zone' })
  detectionWindowStart: Date;

  @Column({ type: 'timestamp with time zone' })
  detectionWindowEnd: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('ai_governance_monitoring_config')
@Index(['modelId'], { unique: true })
export class ModelMonitoringConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  modelId: string;

  @ManyToOne(() => ModelRegistry)
  @JoinColumn({ name: 'model_id' })
  model: ModelRegistry;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'jsonb', nullable: true })
  dataDriftConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  conceptDriftConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  performanceConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  latencyConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  errorRateConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  throughputConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  resourceConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  alertingConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  notificationChannels: Record<string, any>;

  @Column({ type: 'int', default: 300 })
  checkIntervalSeconds: number;

  @Column({ type: 'int', default: 86400 })
  baselineWindowSeconds: number;

  @Column({ type: 'int', default: 3600 })
  detectionWindowSeconds: number;

  @Column({ type: 'int', default: 1000 })
  minSampleSize: number;

  @Column({ type: 'jsonb', nullable: true })
  customMetrics: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_governance_model_performance_snapshot')
@Index(['modelId', 'windowEnd'])
@Index(['deploymentId', 'windowEnd'])
export class ModelPerformanceSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  modelId: string;

  @ManyToOne(() => ModelRegistry)
  @JoinColumn({ name: 'model_id' })
  model: ModelRegistry;

  @Column({ type: 'uuid', nullable: true })
  deploymentId: string;

  @Column({ type: 'jsonb' })
  metrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  confusionMatrix: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  rocCurve: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  precisionRecallCurve: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  calibrationCurve: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  featureImportance: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  segmentPerformance: Record<string, any>;

  @Column({ type: 'int' })
  sampleCount: number;

  @Column({ type: 'timestamp with time zone' })
  windowStart: Date;

  @Column({ type: 'timestamp with time zone' })
  windowEnd: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
