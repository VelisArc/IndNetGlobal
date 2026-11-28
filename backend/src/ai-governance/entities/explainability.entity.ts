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

export enum ExplainabilityMethod {
  SHAP = 'shap',
  LIME = 'lime',
  INTEGRATED_GRADIENTS = 'integrated_gradients',
  GRADIENT_SHAP = 'gradient_shap',
  DEEP_SHAP = 'deep_shap',
  KERNEL_SHAP = 'kernel_shap',
  TREE_SHAP = 'tree_shap',
  PERMUTATION = 'permutation',
  FEATURE_ABLATION = 'feature_ablation',
  FEATURE_PERMUTATION = 'feature_permutation',
  ANCHOR = 'anchor',
  COUNTERFACTUAL = 'counterfactual',
  PROTOTYPE = 'prototype',
  CUSTOM = 'custom',
}

export enum ExplainabilityScope {
  GLOBAL = 'global',
  LOCAL = 'local',
  COHORT = 'cohort',
}

export enum ExplainabilityStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

@Entity('ai_governance_explainability_report')
@Index(['modelId', 'scope', 'status'])
@Index(['modelId', 'method', 'createdAt'])
@Index(['deploymentId', 'createdAt'])
export class ModelExplainabilityReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  modelId: string;

  @ManyToOne(() => ModelRegistry, (m) => m.explainabilityReports)
  @JoinColumn({ name: 'model_id' })
  model: ModelRegistry;

  @Column({ type: 'uuid', nullable: true })
  deploymentId: string;

  @Column({
    type: 'enum',
    enum: ExplainabilityMethod,
  })
  method: ExplainabilityMethod;

  @Column({
    type: 'enum',
    enum: ExplainabilityScope,
  })
  scope: ExplainabilityScope;

  @Column({ length: 100, nullable: true })
  cohortId: string;

  @Column({ type: 'jsonb', nullable: true })
  cohortFilters: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ExplainabilityStatus,
    default: ExplainabilityStatus.PENDING,
  })
  status: ExplainabilityStatus;

  @Column({ type: 'jsonb', nullable: true })
  globalExplanations: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  localExplanations: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  featureImportance: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  interactionEffects: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  partialDependence: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  accumulatedLocalEffects: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  shapValues: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  counterfactuals: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  anchors: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  prototypes: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  visualizationData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  computeResources: Record<string, any>;

  @Column({ type: 'int', nullable: true })
  computationTimeMs: number;

  @Column({ type: 'uuid', nullable: true })
  requestedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completedAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export enum FairnessMetricType {
  DEMOGRAPHIC_PARITY = 'demographic_parity',
  EQUAL_OPPORTUNITY = 'equal_opportunity',
  EQUALIZED_ODDS = 'equalized_odds',
  CALIBRATION = 'calibration',
  INDIVIDUAL_FAIRNESS = 'individual_fairness',
  COUNTERFACTUAL_FAIRNESS = 'counterfactual_fairness',
  DISPARATE_IMPACT = 'disparate_impact',
  STATISTICAL_PARITY = 'statistical_parity',
  FALSE_POSITIVE_RATE_PARITY = 'false_positive_rate_parity',
  FALSE_NEGATIVE_RATE_PARITY = 'false_negative_rate_parity',
  POSITIVE_PREDICTIVE_VALUE_PARITY = 'positive_predictive_value_parity',
  NEGATIVE_PREDICTIVE_VALUE_PARITY = 'negative_predictive_value_parity',
  ACCURACY_PARITY = 'accuracy_parity',
  CUSTOM = 'custom',
}

export enum FairnessStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum BiasSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('ai_governance_fairness_report')
@Index(['modelId', 'status'])
@Index(['modelId', 'protectedAttribute', 'createdAt'])
@Index(['deploymentId', 'createdAt'])
export class ModelFairnessReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  modelId: string;

  @ManyToOne(() => ModelRegistry, (m) => m.fairnessReports)
  @JoinColumn({ name: 'model_id' })
  model: ModelRegistry;

  @Column({ type: 'uuid', nullable: true })
  deploymentId: string;

  @Column({ length: 100 })
  protectedAttribute: string;

  @Column({ type: 'jsonb', nullable: true })
  protectedAttributeValues: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  privilegedGroups: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  unprivilegedGroups: Record<string, any>;

  @Column({
    type: 'enum',
    enum: FairnessStatus,
    default: FairnessStatus.PENDING,
  })
  status: FairnessStatus;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metricDetails: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  disparities: Record<string, any>;

  @Column({
    type: 'enum',
    enum: BiasSeverity,
    nullable: true,
  })
  overallBiasSeverity: BiasSeverity;

  @Column({ type: 'boolean', default: false })
  passesThresholds: boolean;

  @Column({ type: 'jsonb', nullable: true })
  thresholds: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  mitigationRecommendations: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  visualizationData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  requestedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completedAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_governance_fairness_metric')
@Index(['reportId', 'metricType'])
export class FairnessMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  reportId: string;

  @ManyToOne(() => ModelFairnessReport, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'report_id' })
  report: ModelFairnessReport;

  @Column({
    type: 'enum',
    enum: FairnessMetricType,
  })
  metricType: FairnessMetricType;

  @Column({ type: 'decimal', precision: 10, scale: 6 })
  value: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  threshold: number;

  @Column({ type: 'boolean', nullable: true })
  passesThreshold: boolean;

  @Column({ type: 'jsonb', nullable: true })
  breakdown: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  confidenceInterval: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('ai_governance_explainability_config')
@Index(['modelId'], { unique: true })
export class ExplainabilityConfig {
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
  globalConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  localConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  cohortConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  defaultMethods: ExplainabilityMethod[];

  @Column({ type: 'int', default: 100 })
  maxLocalExplanations: number;

  @Column({ type: 'int', default: 50 })
  maxFeaturesPerExplanation: number;

  @Column({ type: 'boolean', default: true })
  includeVisualizations: boolean;

  @Column({ type: 'boolean', default: false })
  autoGenerateOnDeploy: boolean;

  @Column({ type: 'jsonb', nullable: true })
  scheduleConfig: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_governance_fairness_config')
@Index(['modelId'], { unique: true })
export class FairnessConfig {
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
  protectedAttributes: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  privilegedGroups: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  unprivilegedGroups: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metricsToEvaluate: FairnessMetricType[];

  @Column({ type: 'jsonb', nullable: true })
  thresholds: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  autoGenerateOnDeploy: boolean;

  @Column({ type: 'jsonb', nullable: true })
  scheduleConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  mitigationConfig: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}