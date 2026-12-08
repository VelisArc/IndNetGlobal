import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum AnomalyType {
  STATISTICAL_OUTLIER = 'statistical_outlier',
  PATTERN_DEVIATION = 'pattern_deviation',
  THRESHOLD_BREACH = 'threshold_breach',
  TREND_REVERSAL = 'trend_reversal',
  SEASONALITY_BREAK = 'seasonality_break',
  CORRELATION_BREAKDOWN = 'correlation_breakdown',
  CLUSTER_ANOMALY = 'cluster_anomaly',
  FORECAST_ERROR = 'forecast_error',
  DATA_QUALITY = 'data_quality',
  BEHAVIORAL = 'behavioral',
}

export enum AnomalySeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum AnomalyStatus {
  DETECTED = 'detected',
  TRIAGED = 'triaged',
  INVESTIGATING = 'investigating',
  CONFIRMED = 'confirmed',
  FALSE_POSITIVE = 'false_positive',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
}

export enum DetectionMethod {
  STATISTICAL = 'statistical',
  ML_ISOLATION_FOREST = 'ml_isolation_forest',
  ML_AUTOENCODER = 'ml_autoencoder',
  ML_LSTM = 'ml_lstm',
  ML_PROPHET = 'ml_prophet',
  RULE_BASED = 'rule_based',
  ENSEMBLE = 'ensemble',
  HUMAN_REPORTED = 'human_reported',
}

@Entity('anomaly_alerts')
@Index(['organization_id', 'anomaly_type'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'detected_at'])
@Index(['module', 'entity_type', 'entity_id'])
@Index(['correlation_id'])
export class AnomalyAlertEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @Column({
    name: 'anomaly_type',
    type: 'enum',
    enum: AnomalyType,
  })
  anomaly_type: AnomalyType;

  @Column({
    name: 'severity',
    type: 'enum',
    enum: AnomalySeverity,
    default: AnomalySeverity.MEDIUM,
  })
  severity: AnomalySeverity;

  @Column({
    name: 'status',
    type: 'enum',
    enum: AnomalyStatus,
    default: AnomalyStatus.DETECTED,
  })
  status: AnomalyStatus;

  @Column({
    name: 'detection_method',
    type: 'enum',
    enum: DetectionMethod,
  })
  detection_method: DetectionMethod;

  @Column({ name: 'module', length: 100 })
  module: string;

  @Column({ name: 'entity_type', length: 100 })
  entity_type: string;

  @Column({ name: 'entity_id' })
  entity_id: string;

  @Column({ name: 'metric_name', length: 200 })
  metric_name: string;

  @Column({ name: 'metric_value', type: 'decimal', precision: 20, scale: 6 })
  metric_value: number;

  @Column({ name: 'expected_value', type: 'decimal', precision: 20, scale: 6, nullable: true })
  expected_value: number;

  @Column({ name: 'deviation_score', type: 'decimal', precision: 10, scale: 4, nullable: true })
  deviation_score: number;

  @Column({ name: 'confidence_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ name: 'historical_context', type: 'jsonb', nullable: true })
  historical_context: Record<string, any>;

  @Column({ name: 'contributing_factors', type: 'jsonb', default: [] })
  contributing_factors: Array<{
    factor: string;
    value: any;
    weight: number;
    description: string;
  }>;

  @Column({ name: 'related_anomalies', type: 'jsonb', default: [] })
  related_anomalies: string[];

  @Column({ name: 'correlation_id', nullable: true })
  correlation_id: string;

  @Column({ name: 'root_cause_hypothesis', type: 'text', nullable: true })
  root_cause_hypothesis: string;

  @Column({ name: 'investigation_notes', type: 'text', nullable: true })
  investigation_notes: string;

  @Column({ name: 'resolution', type: 'text', nullable: true })
  resolution: string;

  @Column({ name: 'detected_at', type: 'timestamptz' })
  detected_at: Date;

  @Column({ name: 'triaged_at', type: 'timestamptz', nullable: true })
  triaged_at: Date;

  @Column({ name: 'triaged_by', nullable: true })
  triaged_by: string;

  @Column({ name: 'investigated_at', type: 'timestamptz', nullable: true })
  investigated_at: Date;

  @Column({ name: 'investigated_by', nullable: true })
  investigated_by: string;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolved_at: Date;

  @Column({ name: 'resolved_by', nullable: true })
  resolved_by: string;

  @Column({ name: 'suppressed_until', type: 'timestamptz', nullable: true })
  suppressed_until: Date;

  @Column({ name: 'suppressed_by', nullable: true })
  suppressed_by: string;

  @Column({ name: 'suppression_reason', type: 'text', nullable: true })
  suppression_reason: string;

  @Column({ name: 'notification_sent', default: false })
  notification_sent: boolean;

  @Column({ name: 'notification_channels', type: 'jsonb', default: [] })
  notification_channels: string[];

  @Column({ name: 'escalation_level', type: 'int', default: 0 })
  escalation_level: number;

  @Column({ name: 'escalated_at', type: 'timestamptz', nullable: true })
  escalated_at: Date;

  @Column({ name: 'escalated_to', nullable: true })
  escalated_to: string;

  @Column({ name: 'model_version', nullable: true })
  model_version: string;

  @Column({ name: 'training_data_hash', nullable: true })
  training_data_hash: string;

  @Column({ name: 'feature_importance', type: 'jsonb', nullable: true })
  feature_importance: Record<string, number>;

  @Column({ name: 'tags', type: 'jsonb', default: [] })
  tags: string[];

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ name: 'created_by', nullable: true })
  created_by: string;

  @Column({ name: 'updated_by', nullable: true })
  updated_by: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}