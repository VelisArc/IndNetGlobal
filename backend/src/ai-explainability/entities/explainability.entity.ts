import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ModelEntity } from '../../ai-model-registry/entities/model.entity';

export enum ExplanationMethod {
  SHAP = 'shap',
  LIME = 'lime',
  INTEGRATED_GRADIENTS = 'integrated_gradients',
  GRADIENT_SHAP = 'gradient_shap',
  DEEP_LIFT = 'deep_lift',
  OCCLUSION = 'occlusion',
  FEATURE_PERMUTATION = 'feature_permutation',
  ANCHOR = 'anchor',
  COUNTERFACTUAL = 'counterfactual',
  PROTOTYPE = 'prototype',
  INFLUENCE_FUNCTIONS = 'influence_functions',
  TCAV = 'tcav',
  GRADCAM = 'gradcam',
  ATTENTION_VISUALIZATION = 'attention_visualization',
  CUSTOM = 'custom',
}

export enum ExplanationScope {
  GLOBAL = 'global',
  LOCAL = 'local',
  COHORT = 'cohort',
}

export enum ExplanationStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum BiasMetric {
  DEMOGRAPHIC_PARITY = 'demographic_parity',
  EQUAL_OPPORTUNITY = 'equal_opportunity',
  EQUALIZED_ODDS = 'equalized_odds',
  DISPARATE_IMPACT = 'disparate_impact',
  STATISTICAL_PARITY = 'statistical_parity',
  FALSE_POSITIVE_RATE_DIFFERENCE = 'false_positive_rate_difference',
  FALSE_NEGATIVE_RATE_DIFFERENCE = 'false_negative_rate_difference',
  AVERAGE_ODDS_DIFFERENCE = 'average_odds_difference',
  THEIL_INDEX = 'theil_index',
  CALIBRATION = 'calibration',
  GROUP_FAIRNESS = 'group_fairness',
  INDIVIDUAL_FAIRNESS = 'individual_fairness',
  COUNTERFACTUAL_FAIRNESS = 'counterfactual_fairness',
}

export enum DriftType {
  DATA_DRIFT = 'data_drift',
  CONCEPT_DRIFT = 'concept_drift',
  PREDICTION_DRIFT = 'prediction_drift',
  FEATURE_DRIFT = 'feature_drift',
  LABEL_DRIFT = 'label_drift',
}

@Entity('model_explanations')
@Index(['organizationId', 'modelId', 'status'])
@Index(['organizationId', 'method', 'scope'])
@Index(['organizationId', 'createdBy'])
export class ModelExplanationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'model_id', type: 'uuid' })
  modelId: string;

  @ManyToOne(() => ModelEntity)
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'method', type: 'simple-enum', enum: ExplanationMethod })
  method: ExplanationMethod;

  @Column({ name: 'scope', type: 'simple-enum', enum: ExplanationScope })
  scope: ExplanationScope;

  @Column({ name: 'method_config', type: 'simple-json' })
  methodConfig: {
    numSamples?: number;
    perturbationConfig?: Record<string, any>;
    baseline?: Record<string, any>;
    aggregationMethod?: 'mean' | 'median' | 'max' | 'min';
    kernelWidth?: number;
    regularization?: number;
    maxInteractions?: number;
    featureNames?: string[];
    classNames?: string[];
    [key: string]: any;
  };

  @Column({ name: 'input_data_config', type: 'simple-json' })
  inputDataConfig: {
    sourceType: 'dataset' | 'inference_logs' | 'synthetic' | 'custom';
    sourceId?: string;
    numSamples: number;
    samplingStrategy: 'random' | 'stratified' | 'importance' | 'adversarial';
    filters?: Record<string, any>;
    preprocessing?: Record<string, any>;
  };

  @Column({ name: 'output_config', type: 'simple-json', nullable: true })
  outputConfig: {
    format: 'json' | 'csv' | 'parquet' | 'html' | 'plotly';
    includeVisualizations: boolean;
    includeRawValues: boolean;
    topKFeatures?: number;
    threshold?: number;
  };

  @Column({ name: 'status', type: 'simple-enum', enum: ExplanationStatus, default: ExplanationStatus.PENDING })
  status: ExplanationStatus;

  @Column({ name: 'progress', type: 'int', default: 0 })
  progress: number;

  @Column({ name: 'results', type: 'simple-json', nullable: true })
  results: {
    globalImportance?: Record<string, number>;
    localExplanations?: Array<{
      instanceId: string;
      features: Record<string, number>;
      prediction: any;
      baseline: any;
    }>;
    featureInteractions?: Array<{
      feature1: string;
      feature2: string;
      interactionStrength: number;
    }>;
    visualizations?: Record<string, string>;
    summary?: {
      topFeatures: Array<{ feature: string; importance: number }>;
      stabilityScore: number;
      faithfulnessScore: number;
    };
  };

  @Column({ name: 'metadata', type: 'simple-json', nullable: true })
  metadata: {
    computeTimeMs: number;
    memoryUsedMb: number;
    numSamplesProcessed: number;
    hardwareConfig?: Record<string, any>;
    softwareVersions?: Record<string, string>;
    currentSample?: number;
    totalSamples?: number;
    estimatedTimeRemaining?: number;
  };

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'is_scheduled', type: 'boolean', default: false })
  isScheduled: boolean;

  @Column({ name: 'schedule_cron', type: 'string', nullable: true })
  scheduleCron: string;

  @Column({ name: 'last_run_at', type: 'timestamp', nullable: true })
  lastRunAt: Date;

  @Column({ name: 'next_run_at', type: 'timestamp', nullable: true })
  nextRunAt: Date;
}

@Entity('bias_assessments')
@Index(['organizationId', 'modelId', 'status'])
@Index(['organizationId', 'protectedAttribute'])
export class BiasAssessmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'model_id', type: 'uuid' })
  modelId: string;

  @ManyToOne(() => ModelEntity)
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;

  @Column({ name: 'explanation_id', type: 'uuid', nullable: true })
  explanationId: string;

  @ManyToOne(() => ModelExplanationEntity, { nullable: true })
  @JoinColumn({ name: 'explanation_id' })
  explanation: ModelExplanationEntity;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'protected_attributes', type: 'simple-json' })
  protectedAttributes: Array<{
    name: string;
    type: 'categorical' | 'continuous';
    values?: string[];
    privilegedGroups?: string[];
    unprivilegedGroups?: string[];
  }>;

  @Column({ name: 'target_variable', length: 255 })
  targetVariable: string;

  @Column({ name: 'favorable_outcome', type: 'simple-json' })
  favorableOutcome: any;

  @Column({ name: 'metrics', type: 'simple-json' })
  metrics: Array<{
    name: BiasMetric;
    value: number;
    threshold: number;
    passed: boolean;
    confidenceInterval?: [number, number];
    details?: Record<string, any>;
  }>;

  @Column({ name: 'overall_score', type: 'decimal', precision: 5, scale: 2 })
  overallScore: number;

  @Column({ name: 'overall_passed', type: 'boolean' })
  overallPassed: boolean;

  @Column({ name: 'dataset_config', type: 'simple-json' })
  datasetConfig: {
    sourceType: 'training' | 'test' | 'production' | 'custom';
    sourceId?: string;
    numSamples: number;
    samplingStrategy: string;
  };

  @Column({ name: 'mitigation_config', type: 'simple-json', nullable: true })
  mitigationConfig: {
    method: 'preprocessing' | 'inprocessing' | 'postprocessing' | 'adversarial';
    technique: string;
    params: Record<string, any>;
    targetMetrics: BiasMetric[];
  };

  @Column({ name: 'mitigation_results', type: 'simple-json', nullable: true })
  mitigationResults: {
    originalMetrics: Record<string, number>;
    mitigatedMetrics: Record<string, number>;
    improvement: Record<string, number>;
    tradeoffs: Record<string, number>;
  };

  @Column({ name: 'status', length: 50, default: 'pending' })
  status: string;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'is_scheduled', type: 'boolean', default: false })
  isScheduled: boolean;

  @Column({ name: 'schedule_cron', type: 'string', nullable: true })
  scheduleCron: string;
}

@Entity('model_drift_detections')
@Index(['organizationId', 'modelId', 'driftType', 'detectedAt'])
@Index(['organizationId', 'status'])
export class ModelDriftDetectionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'model_id', type: 'uuid' })
  modelId: string;

  @ManyToOne(() => ModelEntity)
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;

  @Column({ name: 'drift_type', type: 'simple-enum', enum: DriftType })
  driftType: DriftType;

  @Column({ name: 'detection_method', length: 100 })
  detectionMethod: string;

  @Column({ name: 'reference_window', type: 'simple-json' })
  referenceWindow: {
    startDate: Date;
    endDate: Date;
    numSamples: number;
    statistics: Record<string, any>;
  };

  @Column({ name: 'current_window', type: 'simple-json' })
  currentWindow: {
    startDate: Date;
    endDate: Date;
    numSamples: number;
    statistics: Record<string, any>;
  };

  @Column({ name: 'drift_score', type: 'decimal', precision: 5, scale: 4 })
  driftScore: number;

  @Column({ name: 'threshold', type: 'decimal', precision: 5, scale: 4 })
  threshold: number;

  @Column({ name: 'drift_detected', type: 'boolean' })
  driftDetected: boolean;

  @Column({ name: 'severity', type: 'simple-enum', enum: ['low', 'medium', 'high', 'critical'] })
  severity: 'low' | 'medium' | 'high' | 'critical';

  @Column({ name: 'affected_features', type: 'simple-json', nullable: true })
  affectedFeatures: Array<{
    feature: string;
    driftScore: number;
    pValue: number;
    distributionChange: Record<string, any>;
  }>;

  @Column({ name: 'details', type: 'simple-json', nullable: true })
  details: Record<string, any>;

  @Column({ name: 'status', length: 50, default: 'detected' })
  status: string;

  @Column({ name: 'acknowledged_at', type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @Column({ name: 'acknowledged_by', type: 'uuid', nullable: true })
  acknowledgedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'acknowledged_by' })
  acknowledger: User;

  @Column({ name: 'resolved_at', type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ name: 'resolution_action', type: 'text', nullable: true })
  resolutionAction: string;

  @Column({ name: 'detected_at', type: 'timestamp' })
  detectedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('explanation_templates')
@Index(['organizationId', 'modelType'])
export class ExplanationTemplateEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'model_type', length: 100 })
  modelType: string;

  @Column({ name: 'task_type', length: 100 })
  taskType: string;

  @Column({ name: 'methods', type: 'simple-json' })
  methods: Array<{
    method: ExplanationMethod;
    config: Record<string, any>;
    priority: number;
  }>;

  @Column({ name: 'default_scope', type: 'simple-enum', enum: ExplanationScope })
  defaultScope: ExplanationScope;

  @Column({ name: 'output_config', type: 'simple-json' })
  outputConfig: Record<string, any>;

  @Column({ name: 'use_cases', type: 'simple-json', default: '[]' })
  useCases: string[];

  @Column({ name: 'is_system', type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ name: 'is_public', type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('counterfactual_explanations')
@Index(['organizationId', 'modelId', 'createdAt'])
export class CounterfactualExplanationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'model_id', type: 'uuid' })
  modelId: string;

  @ManyToOne(() => ModelEntity)
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;

  @Column({ name: 'explanation_id', type: 'uuid', nullable: true })
  explanationId: string;

  @ManyToOne(() => ModelExplanationEntity, { nullable: true })
  @JoinColumn({ name: 'explanation_id' })
  explanation: ModelExplanationEntity;

  @Column({ name: 'instance_id', length: 255 })
  instanceId: string;

  @Column({ name: 'original_input', type: 'simple-json' })
  originalInput: Record<string, any>;

  @Column({ name: 'original_prediction', type: 'simple-json' })
  originalPrediction: any;

  @Column({ name: 'target_prediction', type: 'simple-json' })
  targetPrediction: any;

  @Column({ name: 'counterfactuals', type: 'simple-json' })
  counterfactuals: Array<{
    features: Record<string, any>;
    prediction: any;
    distance: number;
    sparsity: number;
    plausibility: number;
    actionability: number;
  }>;

  @Column({ name: 'method_config', type: 'simple-json' })
  methodConfig: {
    algorithm: 'dice' | 'wachter' | 'face' | 'c-chvae' | 'custom';
    numCounterfactuals: number;
    maxIterations: number;
    tolerance: number;
    featureWeights?: Record<string, number>;
    immutableFeatures?: string[];
    categoricalFeatures?: string[];
  };

  @Column({ name: 'best_counterfactual', type: 'simple-json', nullable: true })
  bestCounterfactual: {
    features: Record<string, any>;
    distance: number;
    sparsity: number;
    plausibility: number;
  };

  @Column({ name: 'status', length: 50, default: 'pending' })
  status: string;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export const ExplainabilityEntities = [
  ModelExplanationEntity,
  BiasAssessmentEntity,
  ModelDriftDetectionEntity,
  ExplanationTemplateEntity,
  CounterfactualExplanationEntity,
];