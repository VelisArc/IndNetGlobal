import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ExperimentType {
  A_B_TEST = 'a_b_test',
  MULTIVARIATE = 'multivariate',
  BANDIT = 'bandit',
  FACTORIAL = 'factorial',
  SEQUENTIAL = 'sequential',
  FIELD = 'field',
  NATURAL = 'natural',
  QUASI = 'quasi',
  CUSTOM = 'custom',
}

export enum ExperimentStatus {
  DRAFT = 'draft',
  DESIGNING = 'designing',
  REVIEW = 'review',
  APPROVED = 'approved',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  ARCHIVED = 'archived',
}

export enum VariantStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  STOPPED = 'stopped',
  ARCHIVED = 'archived',
}

export interface ExperimentRequest {
  organization_id: string;
  created_by: string;
  name: string;
  description?: string;
  type: ExperimentType;
  hypothesis: Hypothesis;
  variants: Variant[];
  target_metric: TargetMetric;
  segmentation?: SegmentationConfig;
  sample_size?: SampleSizeConfig;
  duration?: DurationConfig;
  guardrails?: GuardrailConfig[];
  randomization?: RandomizationConfig;
  tags?: string[];
}

export interface Hypothesis {
  statement: string;
  null_hypothesis: string;
  alternative_hypothesis: string;
  expected_effect: number;
  minimum_detectable_effect: number;
  direction: 'increase' | 'decrease' | 'two_sided';
  rationale: string;
}

export interface Variant {
  id: string;
  name: string;
  description?: string;
  allocation: number;
  treatment: TreatmentConfig;
  control: boolean;
  status: VariantStatus;
}

/** A variant is stored as part of the experiment's JSON configuration. */
export type ExperimentVariant = Variant;

export interface TreatmentConfig {
  type: 'config_change' | 'feature_flag' | 'ui_change' | 'algorithm' | 'pricing' | 'content' | 'custom';
  parameters: Record<string, any>;
  implementation: ImplementationPlan;
}

export interface ImplementationPlan {
  type: 'feature_flag' | 'config_deploy' | 'code_deploy' | 'manual' | 'api_call';
  steps: ImplementationStep[];
  rollback_plan: string;
  validation: ValidationPlan;
}

export interface ImplementationStep {
  order: number;
  description: string;
  action: string;
  responsible: string;
  estimated_duration: string;
}

export interface ValidationPlan {
  pre_checks: ValidationCheck[];
  post_checks: ValidationCheck[];
  monitoring: MonitoringPlan;
}

export interface ValidationCheck {
  name: string;
  type: 'health' | 'performance' | 'data_quality' | 'business_metric' | 'user_feedback';
  query: string;
  expected_result: any;
  threshold: number;
  critical: boolean;
}

export interface MonitoringPlan {
  metrics: MonitoringMetric[];
  alerts: AlertConfig[];
  dashboard_url?: string;
}

export interface MonitoringMetric {
  name: string;
  query: string;
  aggregation: string;
  window: string;
  baseline?: number;
}

export interface AlertConfig {
  metric: string;
  condition: string;
  threshold: number;
  severity: 'info' | 'warning' | 'critical';
  channels: string[];
}

export interface TargetMetric {
  name: string;
  metric_type: 'conversion' | 'revenue' | 'engagement' | 'retention' | 'satisfaction' | 'custom';
  query: string;
  baseline_value: number;
  minimum_detectable_effect: number;
  confidence_level: number;
  statistical_power: number;
}

export interface SegmentationConfig {
  enabled: boolean;
  segments: SegmentConfig[];
  analyze_per_segment: boolean;
  minimum_segment_size: number;
}

export interface SegmentConfig {
  name: string;
  definition: string;
  allocation_percentage?: number;
}

export interface SampleSizeConfig {
  method: 'fixed' | 'sequential' | 'bayesian' | 'adaptive';
  per_variant: number;
  total: number;
  confidence_level: number;
  statistical_power: number;
  minimum_detectable_effect: number;
  baseline_conversion_rate: number;
}

export interface DurationConfig {
  min_days: number;
  max_days: number;
  early_stopping: EarlyStoppingConfig;
}

export interface EarlyStoppingConfig {
  enabled: boolean;
  rule: 'pocock' | 'obrien_fleming' | 'haybittle_peto' | 'custom';
  alpha_spending: number;
  min_samples_per_variant: number;
  max_duration_days: number;
}

export interface GuardrailConfig {
  metric: string;
  threshold: number;
  direction: 'increase' | 'decrease' | 'both';
  action: 'pause' | 'stop' | 'alert' | 'rollback';
  severity: 'warning' | 'critical';
}

export interface RandomizationConfig {
  method: 'simple' | 'stratified' | 'blocked' | 'clustered' | 'adaptive';
  unit: 'user' | 'session' | 'request' | 'organization' | 'geo';
  hash_function: 'md5' | 'sha256' | 'murmur3' | 'xxhash';
  salt: string;
  consistent: boolean;
}

@Entity('experiments')
@Index(['organizationId', 'status'])
@Index(['type', 'status'])
@Index(['createdBy'])
export class Experiment {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid')
  createdBy: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['a_b_test', 'multivariate', 'bandit', 'factorial', 'sequential', 'field', 'natural', 'quasi', 'custom'] })
  type: string;

  @Column({ type: 'enum', enum: ['draft', 'designing', 'review', 'approved', 'running', 'paused', 'completed', 'failed', 'cancelled', 'archived'], default: 'draft' })
  status: string;

  @Column('jsonb')
  hypothesis: Hypothesis;

  @Column('jsonb')
  variants: Variant[];

  @Column('jsonb')
  target_metric: TargetMetric;

  @Column('jsonb', { nullable: true })
  segmentation: SegmentationConfig;

  @Column('jsonb', { nullable: true })
  sample_size: SampleSizeConfig;

  @Column('jsonb', { nullable: true })
  duration: DurationConfig;

  @Column('jsonb', { nullable: true })
  guardrails: GuardrailConfig[];

  @Column('jsonb', { nullable: true })
  randomization: RandomizationConfig;

  @Column('jsonb', { nullable: true })
  results: ExperimentResult[];

  @Column('jsonb', { nullable: true })
  statistical_analysis: StatisticalAnalysis;

  @Column('jsonb', { nullable: true })
  sequential_analysis: SequentialAnalysis;

  @Column('jsonb', { nullable: true })
  bayesian_analysis: BayesianAnalysis;

  @Column('jsonb', { nullable: true })
  subgroup_analysis: SubgroupAnalysis[];

  @Column('jsonb', { nullable: true })
  guardrail_results: GuardrailResult[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('timestamp', { nullable: true })
  started_at: Date;

  @Column('timestamp', { nullable: true })
  ended_at: Date;

  @Column('uuid', { nullable: true })
  approved_by: string;

  @Column('timestamp', { nullable: true })
  approved_at: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface StatisticalAnalysis {
  method: 'frequentist' | 'bayesian' | 'sequential' | 'both';
  primary_result: PrimaryResult;
  secondary_results: SecondaryResult[];
  assumption_checks: AssumptionCheck[];
  power_analysis: PowerAnalysis;
  effect_size_ci: [number, number];
  p_value: number;
  bayes_factor?: number;
}

export interface PrimaryResult {
  metric: string;
  variant_a: number;
  variant_b: number;
  absolute_difference: number;
  relative_difference: number;
  confidence_interval: [number, number];
  p_value: number;
  statistically_significant: boolean;
  practically_significant: boolean;
  effect_size: number;
  effect_size_ci: [number, number];
}

export interface SecondaryResult {
  metric: string;
  variant_a: number;
  variant_b: number;
  absolute_difference: number;
  relative_difference: number;
  confidence_interval: [number, number];
  p_value: number;
  statistically_significant: boolean;
  adjusted_p_value: number;
}

export interface AssumptionCheck {
  name: string;
  passed: boolean;
  details: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface PowerAnalysis {
  achieved_power: number;
  required_sample_size: number;
  actual_sample_size: number;
  minimum_detectable_effect: number;
}

export interface SequentialAnalysis {
  enabled: boolean;
  method: 'pocock' | 'obrien_fleming' | 'haybittle_peto' | 'lan_demets' | 'custom';
  looks: Look[];
  current_look: number;
  alpha_spent: number;
  alpha_remaining: number;
  stopping_boundary: StoppingBoundary;
}

export interface Look {
  number: number;
  date: Date;
  sample_size: number;
  z_score: number;
  p_value: number;
  crossed_boundary: boolean;
  decision: 'continue' | 'stop_efficacy' | 'stop_futility';
}

export interface StoppingBoundary {
  efficacy_upper: number[];
  efficacy_lower: number[];
  futility_upper: number[];
  futility_lower: number[];
}

export interface BayesianAnalysis {
  enabled: boolean;
  prior: PriorDistribution;
  posterior: PosteriorDistribution;
  probability_better: number;
  expected_loss: number;
  roi_estimate: number;
  credible_interval: [number, number];
  hdi: [number, number];
  rope: [number, number];
  decision: 'implement' | 'do_not_implement' | 'collect_more_data';
}

export interface PriorDistribution {
  type: 'normal' | 'beta' | 'gamma' | 'uniform' | 'custom';
  parameters: Record<string, number>;
}

export interface PosteriorDistribution {
  type: string;
  parameters: Record<string, number>;
  samples: number[];
  mean: number;
  median: number;
  mode: number;
  std: number;
  hdi_95: [number, number];
}

export interface SubgroupAnalysis {
  segment: string;
  sample_size: number;
  result: PrimaryResult;
  interaction_test: InteractionTest;
}

export interface InteractionTest {
  p_value: number;
  significant: boolean;
  direction: 'synergistic' | 'antagonistic' | 'none';
}

export interface GuardrailResult {
  metric: string;
  variant: string;
  value: number;
  threshold: number;
  passed: boolean;
  action_taken?: string;
}

export interface ExperimentResult {
  variant_id: string;
  variant_name: string;
  sample_size: number;
  conversions: number;
  conversion_rate: number;
  revenue: number;
  avg_order_value?: number;
  confidence_interval: [number, number];
  statistical_significance: boolean;
  practical_significance?: boolean;
  bayesian_probability_better?: number;
  expected_loss?: number;
}
