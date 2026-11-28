import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Deployment } from './deployment.entity';

export enum MonitorStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  ERROR = 'error',
  DECOMMISSIONED = 'decommissioned',
}

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
}

export enum DriftType {
  DATA_DRIFT = 'data_drift',
  CONCEPT_DRIFT = 'concept_drift',
  PREDICTION_DRIFT = 'prediction_drift',
  FEATURE_DRIFT = 'feature_drift',
  TARGET_DRIFT = 'target_drift',
  LABEL_DRIFT = 'label_drift',
}

export enum MetricType {
  ACCURACY = 'accuracy',
  PRECISION = 'precision',
  RECALL = 'recall',
  F1 = 'f1',
  AUC = 'auc',
  LOG_LOSS = 'log_loss',
  MEAN_SQUARED_ERROR = 'mean_squared_error',
  MEAN_ABSOLUTE_ERROR = 'mean_absolute_error',
  R2 = 'r2',
  LATENCY = 'latency',
  THROUGHPUT = 'throughput',
  ERROR_RATE = 'error_rate',
  CUSTOM = 'custom',
}

@Entity('ml_model_monitors')
@Index(['deploymentId', 'status'])
@Index(['monitorId'])
@Index(['alertingEnabled'])
export class ModelMonitor {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  deploymentId: string;

  @ManyToOne(() => Deployment, d => d.monitors)
  @JoinColumn({ name: 'deploymentId' })
  deployment: Deployment;

  @Column('varchar', { length: 100 })
  monitorId: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column({ type: 'enum', enum: MonitorStatus, default: MonitorStatus.ACTIVE })
  status: MonitorStatus;

  @Column('boolean', { default: true })
  alertingEnabled: boolean;

  @Column('jsonb')
  metrics: MonitorMetric[];

  @Column('jsonb', { nullable: true })
  driftDetection: DriftDetectionConfig[];

  @Column('jsonb', { nullable: true })
  alerting: AlertConfig;

  @Column('jsonb', { nullable: true })
  sampling: SamplingConfig;

  @Column('jsonb', { nullable: true })
  baselines: BaselineConfig[];

  @Column('jsonb', { nullable: true })
  schedules: ScheduleConfig[];

  @Column('jsonb', { nullable: true })
  integrations: IntegrationConfig[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('timestamp', { nullable: true })
  lastCheckAt: Date;

  @Column('timestamp', { nullable: true })
  lastAlertAt: Date;

  @Column('int', { default: 0 })
  totalChecks: number;

  @Column('int', { default: 0 })
  alertCount: number;

  @Column('jsonb', { nullable: true })
  recentAlerts: RecentAlert[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface MonitorMetric {
  name: string;
  type: MetricType;
  expression: string;
  aggregation: 'avg' | 'sum' | 'min' | 'max' | 'p50' | 'p95' | 'p99' | 'rate' | 'count';
  window: string;
  threshold?: MetricThreshold;
  tags?: Record<string, string>;
  enabled: boolean;
}

export interface MetricThreshold {
  warning?: { operator: 'gt' | 'lt' | 'eq' | 'neq'; value: number };
  critical?: { operator: 'gt' | 'lt' | 'eq' | 'neq'; value: number };
  duration: string;
}

export interface DriftDetectionConfig {
  name: string;
  type: DriftType;
  features: string[];
  referenceDataset: string;
  detectionMethod: 'psi' | 'ks' | 'chi_square' | 'jsd' | 'wasserstein' | 'custom';
  threshold: number;
  window: string;
  minimumSampleSize: number;
  enabled: boolean;
  schedule: string;
  alertOnDrift: boolean;
  customFunction?: string;
}

export interface AlertConfig {
  enabled: boolean;
  channels: AlertChannel[];
  rules: AlertRule[];
  suppression: SuppressionConfig;
  escalation: EscalationConfig;
}

export interface AlertChannel {
  type: 'email' | 'slack' | 'teams' | 'webhook' | 'pagerduty' | 'opsgenie' | 'custom';
  config: Record<string, any>;
  severityFilter: AlertSeverity[];
  template?: string;
}

export interface AlertRule {
  name: string;
  metric: string;
  condition: 'gt' | 'lt' | 'eq' | 'neq' | 'rate_of_change' | 'anomaly';
  threshold: number;
  duration: string;
  severity: AlertSeverity;
  tags?: Record<string, string>;
  enabled: boolean;
}

export interface SuppressionConfig {
  enabled: boolean;
  rules: SuppressionRule[];
  defaultDuration: string;
}

export interface SuppressionRule {
  name: string;
  condition: string;
  duration: string;
  reason: string;
}

export interface EscalationConfig {
  enabled: boolean;
  levels: EscalationLevel[];
  repeatInterval: string;
  maxEscalations: number;
}

export interface EscalationLevel {
  level: number;
  delay: string;
  channels: AlertChannel[];
  notifyOnAck: boolean;
}

export interface SamplingConfig {
  enabled: boolean;
  rate: number;
  strategy: 'random' | 'systematic' | 'stratified' | 'reservoir' | 'adaptive';
  seed?: number;
  maxSamplesPerWindow: number;
}

export interface BaselineConfig {
  name: string;
  metric: string;
  window: string;
  aggregation: 'mean' | 'median' | 'p50' | 'p95' | 'p99' | 'std' | 'min' | 'max';
  updateFrequency: string;
  minimumSamples: number;
  decayFactor?: number;
  seasonality?: SeasonalityConfig;
}

export interface SeasonalityConfig {
  enabled: boolean;
  period: string;
  harmonics: number;
}

export interface ScheduleConfig {
  name: string;
  cron: string;
  timezone: string;
  enabled: boolean;
  catchUp: boolean;
  timeout: string;
}

export interface IntegrationConfig {
  type: 'prometheus' | 'grafana' | 'datadog' | 'newrelic' | 'cloudwatch' | 'custom';
  config: Record<string, any>;
  enabled: boolean;
  metricsPrefix: string;
  labels: Record<string, string>;
}

export interface RecentAlert {
  id: string;
  ruleName: string;
  metric: string;
  value: number;
  threshold: number;
  severity: AlertSeverity;
  triggeredAt: Date;
  acknowledgedAt?: Date;
  acknowledgedBy?: string;
  resolvedAt?: Date;
  resolvedBy?: string;
  channels: string[];
}
