import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import type { RateLimitConfig } from './prescriptive-model.entity';

export enum CausalModelType {
  STRUCTURAL_CAUSAL = 'structural_causal',
  BAYESIAN_NETWORK = 'bayesian_network',
  CAUSAL_FOREST = 'causal_forest',
  DOUBLE_ML = 'double_ml',
  INSTRUMENTAL_VARIABLE = 'instrumental_variable',
  REGRESSION_DISCONTINUITY = 'regression_discontinuity',
  DIFFERENCE_IN_DIFFERENCES = 'difference_in_differences',
  SYNTHETIC_CONTROL = 'synthetic_control',
  MATCHING = 'matching',
  INVERSE_PROBABILITY = 'inverse_probability_weighting',
  G_COMPUTATION = 'g_computation',
  TARGETED_MAXIMUM_LIKELIHOOD = 'targeted_maximum_likelihood',
  MEDIATION = 'mediation',
  MODERATION = 'moderation',
  INTERACTION = 'interaction',
  CUSTOM = 'custom',
}

export enum CausalModelStatus {
  DRAFT = 'draft',
  BUILDING = 'building',
  ESTIMATING = 'estimating',
  VALIDATING = 'validating',
  DEPLOYED = 'deployed',
  MONITORING = 'monitoring',
  ARCHIVED = 'archived',
  FAILED = 'failed',
}

export interface CausalModelRequest {
  organization_id: string;
  created_by: string;
  name: string;
  description?: string;
  type: CausalModelType;
  causal_graph: CausalGraph;
  treatment: TreatmentVariable;
  outcome: OutcomeVariable;
  confounders: Confounder[];
  instruments?: InstrumentalVariable[];
  mediators?: MediatorVariable[];
  effect_modifiers?: EffectModifier[];
  identification_strategy: IdentificationStrategy;
  estimation_method: EstimationMethod;
  sensitivity_analysis: SensitivityAnalysisConfig;
  validation_config: ValidationConfig;
  deployment_config: DeploymentConfig;
  monitoring_config: MonitoringConfig;
}

export interface CausalGraph {
  nodes: CausalNode[];
  edges: CausalEdge[];
  dag: boolean;
  cycles: boolean;
}

export interface CausalNode {
  id: string;
  name: string;
  type: 'treatment' | 'outcome' | 'confounder' | 'mediator' | 'instrument' | 'effect_modifier' | 'collider' | 'unobserved';
  domain: string;
  data_type: 'continuous' | 'binary' | 'categorical' | 'count' | 'time_to_event';
  description: string;
  observed: boolean;
  measurement_error?: number;
}

export interface CausalEdge {
  from: string;
  to: string;
  type: 'causal' | 'confounding' | 'mediation' | 'selection' | 'collider' | 'spurious';
  strength?: number;
  confidence?: number;
  mechanism?: string;
}

export interface TreatmentVariable {
  name: string;
  type: 'binary' | 'continuous' | 'categorical' | 'dose' | 'time_varying';
  levels: string[];
  assignment_mechanism: 'randomized' | 'observational' | 'quasi_experimental' | 'self_selected';
  compliance: 'perfect' | 'imperfect' | 'non_compliance' | 'unknown';
  dose_response: boolean;
}

export interface OutcomeVariable {
  name: string;
  type: 'continuous' | 'binary' | 'categorical' | 'count' | 'time_to_event' | 'multivariate';
  time_horizon?: string;
  censoring: 'none' | 'right' | 'left' | 'interval' | 'informative';
  competing_risks: boolean;
}

export interface Confounder {
  name: string;
  type: 'pre_treatment' | 'post_treatment' | 'time_varying' | 'unmeasured';
  adjustment_method: 'regression' | 'matching' | 'weighting' | 'stratification' | 'g_computation' | 'tmle' | 'double_ml' | 'custom';
  balance_threshold: number;
  sensitivity: ConfounderSensitivity;
}

export interface ConfounderSensitivity {
  gamma: number;
  delta: number;
  method: 'rosenbaum' | 'vanderweele' | 'ding' | 'custom';
  bounds: [number, number];
}

export interface InstrumentalVariable {
  name: string;
  relevance: 'strong' | 'weak' | 'unknown';
  exclusion_restriction: 'plausible' | 'questionable' | 'violated';
  monotonicity: 'assumed' | 'tested' | 'violated' | 'unknown';
  strength: number;
  f_statistic: number;
}

export interface MediatorVariable {
  name: string;
  type: 'continuous' | 'binary' | 'categorical';
  path: 'direct' | 'indirect' | 'both';
  proportion_mediated: number;
  controlled_direct_effect: boolean;
}

export interface EffectModifier {
  name: string;
  type: 'categorical' | 'continuous';
  levels: string[];
  interaction_type: 'additive' | 'multiplicative' | 'both';
  tested: boolean;
  significant: boolean;
}

export interface IdentificationStrategy {
  method: 'backdoor' | 'frontdoor' | 'instrumental_variable' | 'mediation' | 'front_door' | 'do_calculus' | 'g_computation' | 'ipw' | 'g_estimation' | 'tmle' | 'double_ml' | 'synthetic_control' | 'diff_in_diff' | 'rdd' | 'custom';
  assumptions: CausalAssumption[];
  positivity_check: PositivityCheck;
  overlap_check: OverlapCheck;
  transportability: TransportabilityAssessment;
}

export interface CausalAssumption {
  assumption: 'consistency' | 'positivity' | 'exchangeability' | 'no_interference' | 'correct_model' | 'no_measurement_error' | 'no_unmeasured_confounding' | 'monotonicity' | 'exclusion_restriction' | 'instrument_exogeneity' | 'monotonic_treatment_response' | 'custom';
  description: string;
  justification: string;
  testable: boolean;
  test_result?: 'passed' | 'failed' | 'inconclusive';
  sensitivity?: number;
}

export interface PositivityCheck {
  method: 'propensity_score' | 'covariate_balance' | 'truncation' | 'weight_truncation' | 'custom';
  threshold: number;
  violations: PositivityViolation[];
  remediation: 'truncate' | 'weight' | 'restrict_population' | 'model' | 'none';
}

export interface PositivityViolation {
  covariate_pattern: string;
  propensity_score: number;
  count: number;
  severity: 'mild' | 'moderate' | 'severe';
}

export interface OverlapCheck {
  method: 'propensity_score_overlap' | 'covariate_overlap' | 'mahalanobis' | 'ks' | 'custom';
  overlap_region: number;
  common_support: boolean;
  excluded_units: number;
}

export interface TransportabilityAssessment {
  source_population: string;
  target_population: string;
  transportable: boolean;
  selection_bias: SelectionBiasAssessment;
  effect_modifiers: EffectModifier[];
}

export interface SelectionBiasAssessment {
  s_variable: string;
  magnitude: number;
  adjusted_estimate: number;
  bias: number;
}

export interface EffectModifier {
  name: string;
  modifies: 'ate' | 'att' | 'atc' | 'cate' | 'lte';
  magnitude: number;
  confidence: number;
  mechanism: string;
}

export interface EstimationMethod {
  method: 'regression' | 'matching' | 'ipw' | 'dr' | 'tmle' | 'g_computation' | 'double_ml' | 'bart' | 'causal_forest' | 'bayesian' | 'sem' | 'custom';
  hyperparameters: Record<string, any>;
  regularization: RegularizationConfig;
  cross_fitting: boolean;
  n_folds: number;
  ensemble: boolean;
  bootstrap: BootstrapConfig;
}

export interface RegularizationConfig {
  type: 'l1' | 'l2' | 'elastic_net' | 'group_lasso' | 'sparse_group_lasso' | 'adaptive' | 'none';
  lambda: number;
  alpha: number;
  cv_folds: number;
}

export interface BootstrapConfig {
  enabled: boolean;
  n_bootstrap: number;
  confidence_level: number;
  method: 'percentile' | 'bca' | 'studentized' | 'custom';
}

export interface SensitivityAnalysisConfig {
  enabled: boolean;
  methods: ('e_value' | 'rosenbaum' | 'vanderweele' | 'ding' | 'cinelli_hazlett' | 'imbens' | 'robins' | 'custom')[];
  parameters: SensitivityParameter[];
  bounds: SensitivityBounds;
}

export interface SensitivityParameter {
  name: string;
  type: 'unmeasured_confounding' | 'measurement_error' | 'selection_bias' | 'model_misspecification' | 'interference' | 'custom';
  range: [number, number];
  prior?: [number, number];
}

export interface SensitivityBounds {
  ate_bounds: [number, number];
  att_bounds: [number, number];
  atc_bounds: [number, number];
  e_value: number;
  robustness_value: number;
}

export interface ValidationConfig {
  internal: InternalValidationConfig;
  external: ExternalValidationConfig;
  synthetic: SyntheticValidationConfig;
  cross_validation: CrossValidationConfig;
}

export interface InternalValidationConfig {
  enabled: boolean;
  methods: ('cross_validation' | 'bootstrap' | 'leave_one_out' | 'nested_cv' | 'time_series_split')[];
  n_folds: number;
  metrics: ('ate_bias' | 'ate_rmse' | 'cate_rmse' | 'coverage' | 'calibration' | 'rank_correlation' | 'auuc' | 'qini')[];
  significance_level: number;
}

export interface ExternalValidationConfig {
  enabled: boolean;
  datasets: ExternalDataset[];
  transportability_check: boolean;
}

export interface ExternalDataset {
  name: string;
  source: string;
  population: string;
  sample_size: number;
  available_variables: string[];
  overlap: number;
}

export interface SyntheticValidationConfig {
  enabled: boolean;
  n_scenarios: number;
  dgps: DataGeneratingProcess[];
  metrics: string[];
}

export interface DataGeneratingProcess {
  name: string;
  sample_size: number;
  true_ate: number;
  complexity: 'simple' | 'moderate' | 'complex' | 'pathological';
  confounding_strength: number;
  non_linearity: number;
  interactions: boolean;
  heterogeneity: boolean;
}

export interface CrossValidationConfig {
  enabled: boolean;
  n_folds: number;
  stratified: boolean;
  time_series: boolean;
  group_column?: string;
  metrics: string[];
  aggregation: 'mean' | 'median' | 'trimmed_mean' | 'worst_case';
}

export interface DeploymentConfig {
  environment: 'staging' | 'production' | 'shadow' | 'canary';
  api: APIConfig;
  batch: BatchConfig;
  streaming: StreamingConfig;
  ab_testing: ABTestingConfig;
}

export interface APIConfig {
  enabled: boolean;
  endpoints: EndpointConfig[];
  authentication: 'none' | 'api_key' | 'jwt' | 'mtls' | 'oauth2';
  rate_limit: RateLimitConfig;
  timeout: number;
  retries: number;
  circuit_breaker: CircuitBreakerConfig;
}

export interface EndpointConfig {
  path: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  input_schema: Record<string, any>;
  output_schema: Record<string, any>;
  example_request: any;
  example_response: any;
}

export interface CircuitBreakerConfig {
  enabled: boolean;
  threshold: number;
  timeout: number;
  reset_timeout: number;
  fallback: 'error' | 'default' | 'cache' | 'degraded';
}

export interface BatchConfig {
  enabled: boolean;
  schedule: string;
  batch_size: number;
  max_parallelism: number;
  timeout: number;
  retry_policy: RetryPolicy;
  input_source: DataSourceConfig;
  output_sink: DataSinkConfig;
}

export interface DataSourceConfig {
  type: 'database' | 's3' | 'gcs' | 'kafka' | 'pubsub' | 'api' | 'file';
  connection: Record<string, any>;
  query: string;
  format: 'parquet' | 'csv' | 'json' | 'avro' | 'orc';
  partition_column?: string;
  watermark_column?: string;
}

export interface DataSinkConfig {
  type: 'database' | 's3' | 'gcs' | 'kafka' | 'pubsub' | 'api' | 'file';
  connection: Record<string, any>;
  format: 'parquet' | 'csv' | 'json' | 'avro' | 'orc';
  partition_by?: string[];
  write_mode: 'overwrite' | 'append' | 'upsert';
  max_retries: number;
}

export interface StreamingConfig {
  enabled: boolean;
  source: StreamSourceConfig;
  sink: StreamSinkConfig;
  windowing: WindowingConfig;
  watermark: WatermarkConfig;
  state_backend: StateBackendConfig;
  processing_guarantee: 'exactly_once' | 'at_least_once' | 'at_most_once';
}

export interface StreamSourceConfig {
  type: 'kafka' | 'pulsar' | 'kinesis' | 'pubsub' | 'eventhub' | 'custom';
  connection: Record<string, any>;
  topic: string;
  consumer_group: string;
  deserialization: DeserializationConfig;
}

export interface StreamSinkConfig {
  type: 'kafka' | 'pulsar' | 'kinesis' | 'pubsub' | 'eventhub' | 'custom' | 'database' | 's3';
  connection: Record<string, any>;
  topic: string;
  serialization: SerializationConfig;
  partitioning: PartitioningConfig;
}

export interface DeserializationConfig {
  format: 'json' | 'avro' | 'protobuf' | 'csv' | 'custom';
  schema: Record<string, any>;
  schema_registry?: string;
  error_handling: 'skip' | 'fail' | 'dlq' | 'log';
}

export interface SerializationConfig {
  format: 'json' | 'avro' | 'protobuf' | 'csv' | 'custom';
  schema: Record<string, any>;
  schema_registry?: string;
}

export interface PartitioningConfig {
  strategy: 'key' | 'round_robin' | 'custom' | 'range' | 'hash';
  key_field?: string;
  num_partitions: number;
}

export interface WindowingConfig {
  type: 'tumbling' | 'sliding' | 'session' | 'global';
  size: string;
  slide?: string;
  allowed_lateness: string;
  trigger: TriggerConfig;
  accumulation_mode: 'discarding' | 'accumulating' | 'accumulating_and_firing';
}

export interface TriggerConfig {
  type: 'count' | 'time' | 'element' | 'continuous' | 'custom';
  threshold: number;
  window: string;
}

export interface WatermarkConfig {
  enabled: boolean;
  strategy: 'periodic' | 'punctuated' | 'idleness' | 'custom';
  interval: string;
  allowed_lateness: string;
}

export interface StateBackendConfig {
  type: 'memory' | 'rocksdb' | 'custom';
  checkpointing: CheckpointingConfig;
  incremental: boolean;
  compression: boolean;
}

export interface CheckpointingConfig {
  enabled: boolean;
  interval: string;
  mode: 'exactly_once' | 'at_least_once';
  min_pause: number;
  timeout: number;
  max_concurrent: number;
  externalized_cleanup: 'retain_on_cancellation' | 'delete_on_cancellation';
}

export interface ABTestingConfig {
  enabled: boolean;
  variants: ABTestVariant[];
  allocation: AllocationMethod;
  metrics: string[];
  minimum_sample_size: number;
  confidence_level: number;
  statistical_power: number;
}

export interface ABTestVariant {
  name: string;
  weight: number;
  config_overrides: Record<string, any>;
  guardrails: GuardrailConfig[];
}

export interface AllocationMethod {
  type: 'fixed' | 'thompson' | 'ucb' | 'epsilon_greedy' | 'contextual' | 'custom';
  parameters: Record<string, any>;
}

export interface GuardrailConfig {
  metric: string;
  threshold: number;
  direction: 'increase' | 'decrease' | 'both';
  action: 'pause' | 'stop' | 'alert' | 'rollback';
  severity: 'warning' | 'critical';
}

export interface RetryPolicy {
  max_retries: number;
  backoff: BackoffConfig;
  retryable_errors: string[];
}

export interface BackoffConfig {
  type: 'fixed' | 'exponential' | 'linear' | 'custom';
  initial_ms: number;
  multiplier: number;
  max_ms: number;
  jitter: boolean;
}

export interface MonitoringConfig {
  metrics: MonitoringMetric[];
  alerts: AlertConfig[];
  dashboards: string[];
  log_level: 'debug' | 'info' | 'warn' | 'error';
  tracing: TracingConfig;
}

export interface MonitoringMetric {
  name: string;
  type: 'counter' | 'gauge' | 'histogram' | 'summary';
  description: string;
  labels: Record<string, string>;
  buckets?: number[];
}

export interface AlertConfig {
  name: string;
  expression: string;
  severity: 'info' | 'warning' | 'critical';
  duration: string;
  channels: string[];
  labels: Record<string, string>;
  annotations: Record<string, string>;
}

export interface TracingConfig {
  enabled: boolean;
  sampling_rate: number;
  exporter: 'jaeger' | 'zipkin' | 'otlp' | 'console';
  endpoint: string;
  baggage_propagation: boolean;
  trace_context: 'w3c' | 'b3' | 'custom';
}

export interface CausalEffect {
  ate: number;
  att: number;
  atc: number;
  cate: Record<string, number>;
  confidence_interval: [number, number];
  p_value: number;
  standard_error: number;
}

export interface CATEEstimate {
  subgroup: string;
  effect: number;
  confidence_interval: [number, number];
  sample_size: number;
  heterogeneity_test: HeterogeneityTest;
}

export interface HeterogeneityTest {
  statistic: number;
  p_value: number;
  degrees_of_freedom: number;
  significant: boolean;
}

export interface MediationAnalysis {
  direct_effect: number;
  indirect_effect: number;
  total_effect: number;
  proportion_mediated: number;
  controlled_direct_effect: Record<string, number>;
  natural_direct_effect: number;
  natural_indirect_effect: number;
  confidence_intervals: Record<string, [number, number]>;
}

export interface CounterfactualPrediction {
  factual: number;
  counterfactual: number;
  individual_effect: number;
  confidence_interval: [number, number];
  probability_benefit: number;
  expected_loss: number;
}

export interface PolicyRecommendation {
  action: string;
  expected_outcome: number;
  confidence: number;
  conditions: string[];
  cost: number;
  benefit: number;
  risk: string;
  implementation: ImplementationPlan;
}

export interface ImplementationPlan {
  steps: ImplementationStep[];
  timeline: string;
  resources: ResourceRequirement[];
  risks: Risk[];
  success_criteria: SuccessCriterion[];
  rollback_plan: RollbackPlan;
}

export interface ImplementationStep {
  order: number;
  description: string;
  responsible: string;
  duration: string;
  dependencies: string[];
  validation: ValidationCheck[];
}

export interface ValidationCheck {
  name: string;
  type: 'health' | 'performance' | 'data_quality' | 'business_metric' | 'user_feedback';
  query: string;
  expected_result: any;
  threshold: number;
  critical: boolean;
}

export interface ResourceRequirement {
  type: 'compute' | 'storage' | 'network' | 'human' | 'financial';
  quantity: number;
  unit: string;
  cost: number;
  availability: 'available' | 'limited' | 'unavailable';
}

export interface Risk {
  id: string;
  description: string;
  probability: number;
  impact: number;
  mitigation: string;
  owner: string;
  status: 'open' | 'mitigated' | 'accepted' | 'closed';
}

export interface SuccessCriterion {
  metric: string;
  target: number;
  threshold: number;
  measurement: string;
  frequency: string;
}

export interface RollbackPlan {
  triggers: RollbackTrigger[];
  steps: RollbackStep[];
  timeout: string;
  notification_channels: string[];
  data_recovery: DataRecoveryPlan;
}

export interface RollbackTrigger {
  metric: string;
  condition: string;
  threshold: number;
  duration: string;
}

export interface RollbackStep {
  order: number;
  action: string;
  responsible: string;
  duration: string;
  validation: ValidationCheck[];
}

export interface DataRecoveryPlan {
  backup_location: string;
  recovery_point_objective: string;
  recovery_time_objective: string;
  validation: ValidationCheck[];
}
