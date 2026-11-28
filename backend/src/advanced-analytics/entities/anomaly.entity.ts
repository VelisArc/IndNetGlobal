import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum AnomalyType {
  POINT = 'point',
  COLLECTIVE = 'collective',
  CONTEXTUAL = 'contextual',
  SEASONAL = 'seasonal',
  TREND = 'trend',
  LEVEL_SHIFT = 'level_shift',
  VOLATILITY = 'volatility',
  CORRELATION = 'correlation',
}

export enum AnomalySeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum AnomalyStatus {
  NEW = 'new',
  ACKNOWLEDGED = 'acknowledged',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  FALSE_POSITIVE = 'false_positive',
  IGNORED = 'ignored',
  SUPPRESSED = 'suppressed',
}

export enum DetectionMethod {
  STATISTICAL = 'statistical',
  ML_BASED = 'ml_based',
  RULE_BASED = 'rule_based',
  HYBRID = 'hybrid',
  ISOLATION_FOREST = 'isolation_forest',
  LOCAL_OUTLIER_FACTOR = 'local_outlier_factor',
  ONE_CLASS_SVM = 'one_class_svm',
  AUTOENCODER = 'autoencoder',
  LSTM_AE = 'lstm_autoencoder',
  PROPHET = 'prophet',
  ARIMA = 'arima',
  EWMA = 'ewma',
  CUSUM = 'cusum',
  PELT = 'pelt',
  MOVING_AVERAGE = 'moving_average',
  CUSTOM = 'custom',
}

export interface AnomalyDetectionRequest {
  organization_id: string;
  entity_type: string;
  entity_ids?: string[];
  method: DetectionMethod;
  lookback_periods?: number;
  config: Record<string, any>;
  observations?: Array<{
    timestamp: string;
    value: number;
    entity_id?: string;
  }>;
}

@Entity('anomalies')
@Index(['organizationId', 'status'])
@Index(['entityType', 'entityId'])
@Index(['type', 'severity'])
@Index(['detectedAt'])
@Index(['assignedTo'])
export class Anomaly {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('varchar', { length: 100 })
  entityType: string;

  @Column('varchar', { length: 100 })
  entityId: string;

  @Column({ type: 'enum', enum: AnomalyType })
  type: AnomalyType;

  @Column({ type: 'enum', enum: AnomalySeverity })
  severity: AnomalySeverity;

  @Column({ type: 'enum', enum: AnomalyStatus, default: 'new' })
  status: string;

  @Column({ type: 'enum', enum: DetectionMethod })
  detectionMethod: DetectionMethod;

  @Column('decimal', { precision: 20, scale: 10 })
  value: string;

  @Column('decimal', { precision: 20, scale: 10 })
  expectedValue: string;

  @Column('decimal', { precision: 10, scale: 5 })
  deviationPct: string;

  @Column('decimal', { precision: 10, scale: 5, nullable: true })
  zScore: string;

  @Column('decimal', { precision: 10, scale: 5, nullable: true })
  probability: string;

  @Column('jsonb', { nullable: true })
  context: Record<string, any>;

  @Column('jsonb', { nullable: true })
  features: Record<string, any>;

  @Column('jsonb', { nullable: true })
  explanation: ExplanationInfo;

  @Column('timestamp')
  detectedAt: Date;

  @Column('timestamp', { nullable: true })
  resolvedAt: Date;

  @Column('timestamp', { name: 'acknowledged_at', nullable: true })
  acknowledgedAt: Date;

  @Column('uuid', { nullable: true })
  assignedTo: string;

  @Column('text', { nullable: true })
  resolutionNotes: string;

  @Column('jsonb', { nullable: true })
  relatedAnomalies: RelatedAnomaly[];

  @Column('jsonb', { nullable: true })
  rootCause: RootCauseAnalysis;

  @Column('jsonb', { nullable: true })
  impact: ImpactAssessment;

  @Column('jsonb', { nullable: true })
  remediation: RemediationPlan;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface AnomalyDetectionResult {
  anomalies: Anomaly[];
  summary: {
    total_checked: number;
    anomalies_found: number;
    by_severity: Record<AnomalySeverity, number>;
    by_type: Record<AnomalyType, number>;
  };
}

export interface ExplanationInfo {
  method: 'shap' | 'lime' | 'integrated_gradients' | 'feature_importance' | 'counterfactual' | 'custom';
  features: FeatureContribution[];
  global_importance: FeatureImportance[];
  local_importance: FeatureImportance[];
  baseline: number;
  prediction: number;
}

export interface FeatureContribution {
  feature: string;
  contribution: number;
  direction: 'positive' | 'negative';
  percentile: number;
}

export interface FeatureImportance {
  feature: string;
  importance: number;
  rank: number;
}

export interface RelatedAnomaly {
  anomalyId: string;
  relationship: 'same_root_cause' | 'cascade' | 'correlated' | 'similar_pattern' | 'same_entity';
  confidence: number;
}

export interface RootCauseAnalysis {
  identified: boolean;
  root_causes: RootCause[];
  confidence: number;
  methodology: '5_whys' | 'fishbone' | 'fault_tree' | 'pareto' | 'rca_ml' | 'custom';
  investigated_by: string;
  investigated_at: Date;
}

export interface RootCause {
  cause: string;
  category: 'data_quality' | 'system' | 'process' | 'external' | 'human' | 'configuration' | 'capacity' | 'network' | 'code' | 'data';
  confidence: number;
  evidence: string[];
  contributing_factors: string[];
}

export interface ImpactAssessment {
  financial_impact: number;
  operational_impact: 'none' | 'low' | 'medium' | 'high' | 'critical';
  affected_services: string[];
  affected_users: number;
  sla_breach: boolean;
  revenue_at_risk: number;
  compliance_risk: boolean;
  reputational_risk: 'none' | 'low' | 'medium' | 'high';
}

export interface RemediationPlan {
  actions: RemediationAction[];
  estimated_effort: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  owner: string;
  due_date: string;
  dependencies: string[];
  rollback_plan: string;
  validation_criteria: string[];
}

export interface RemediationAction {
  id: string;
  description: string;
  type: 'code_change' | 'config_change' | 'infrastructure' | 'data_fix' | 'process_change' | 'monitoring' | 'alerting' | 'documentation' | 'training';
  effort: string;
  owner: string;
  due_date: string;
  status: 'pending' | 'in_progress' | 'completed' | 'blocked' | 'cancelled';
  validation: string;
}
