import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum PrescriptiveModelType {
  DECISION_TREE = 'decision_tree',
  RANDOM_FOREST = 'random_forest',
  GRADIENT_BOOSTING = 'gradient_boosting',
  NEURAL_NETWORK = 'neural_network',
  REINFORCEMENT_LEARNING = 'reinforcement_learning',
  LINEAR_PROGRAMMING = 'linear_programming',
  CONSTRAINT_PROGRAMMING = 'constraint_programming',
  MARKOV_DECISION_PROCESS = 'markov_decision_process',
  MULTI_ARMED_BANDIT = 'multi_armed_bandit',
  CONTEXTUAL_BANDIT = 'contextual_bandit',
  EVOLUTIONARY = 'evolutionary',
  SIMULATION = 'simulation',
  CUSTOM = 'custom',
}

export enum PrescriptiveModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  VALIDATING = 'validating',
  DEPLOYED = 'deployed',
  MONITORING = 'monitoring',
  RETIRED = 'retired',
  FAILED = 'failed',
}

export enum RecommendationStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXECUTED = 'executed',
  EXPIRED = 'expired',
  SUPERSEDED = 'superseded',
}

export interface PrescriptiveModelRequest {
  organization_id: string;
  created_by: string;
  name: string;
  description?: string;
  type: PrescriptiveModelType;
  objective: ObjectiveFunction;
  action_space: ActionSpace;
  state_space: StateSpace;
  reward_function: RewardFunction;
  constraints: Constraint[];
  training_config: TrainingConfig;
  evaluation_config: EvaluationConfig;
  deployment_config: DeploymentConfig;
  monitoring_config: MonitoringConfig;
}

export interface ObjectiveFunction {
  type: 'maximize' | 'minimize';
  expression: string;
  variables: string[];
  weight?: number;
}

export interface ActionSpace {
  type: 'discrete' | 'continuous' | 'hybrid';
  actions: Action[];
  constraints?: ActionConstraint[];
}

export interface Action {
  name: string;
  type: 'continuous' | 'discrete' | 'binary' | 'categorical';
  parameters: Record<string, ActionParameter>;
  constraints?: ActionConstraint[];
  cost?: number;
  reversible: boolean;
}

export interface ActionParameter {
  name: string;
  type: 'continuous' | 'discrete' | 'binary' | 'categorical';
  min?: number;
  max?: number;
  categories?: string[];
  default?: any;
}

export interface ActionConstraint {
  type: 'precondition' | 'postcondition' | 'invariant' | 'resource' | 'temporal' | 'mutual_exclusion';
  expression: string;
  severity: 'hard' | 'soft';
  penalty?: number;
}

export interface StateSpace {
  features: StateFeature[];
  transitions: StateTransition[];
  terminal_states: string[];
}

export interface StateFeature {
  name: string;
  type: 'continuous' | 'discrete' | 'binary' | 'categorical' | 'vector';
  description: string;
  range?: [number, number];
  categories?: string[];
  observable: boolean;
}

export interface StateTransition {
  from: string;
  to: string;
  action: string;
  probability: number;
  reward?: number;
}

export interface RewardFunction {
  type: 'immediate' | 'discounted' | 'average' | 'risk_sensitive' | 'multi_objective';
  expression: string;
  discount_factor?: number;
  risk_parameter?: number;
  weights?: Record<string, number>;
  baseline?: number;
}

export interface Constraint {
  name: string;
  type: 'hard' | 'soft' | 'chance' | 'budget' | 'resource' | 'regulatory' | 'safety' | 'fairness' | 'custom';
  expression: string;
  penalty?: number;
  weight?: number;
}

export interface TrainingConfig {
  algorithm: string;
  hyperparameters: Record<string, any>;
  episodes: number;
  steps_per_episode: number;
  batch_size: number;
  learning_rate: number;
  exploration: ExplorationConfig;
  replay_buffer: ReplayBufferConfig;
  network: NetworkConfig;
  distributed: DistributedConfig;
}

export interface ExplorationConfig {
  strategy: 'epsilon_greedy' | 'softmax' | 'ucb' | 'thompson' | 'noisy_net' | 'parameter_noise' | 'curiosity';
  initial_epsilon: number;
  final_epsilon: number;
  decay_steps: number;
  temperature?: number;
}

export interface ReplayBufferConfig {
  capacity: number;
  prioritized: boolean;
  alpha: number;
  beta: number;
  beta_annealing: number;
}

export interface NetworkConfig {
  architecture: 'mlp' | 'cnn' | 'rnn' | 'lstm' | 'gru' | 'transformer' | 'custom';
  layers: LayerConfig[];
  activation: string;
  dropout: number;
  normalization: 'batch' | 'layer' | 'instance' | 'group' | 'none';
  optimizer: OptimizerConfig;
}

export interface LayerConfig {
  type: 'dense' | 'conv1d' | 'conv2d' | 'lstm' | 'gru' | 'attention' | 'embedding' | 'custom';
  units: number;
  activation: string;
  dropout: number;
  regularization?: RegularizationConfig;
}

export interface RegularizationConfig {
  l1: number;
  l2: number;
  dropout: number;
}

export interface OptimizerConfig {
  type: 'adam' | 'sgd' | 'rmsprop' | 'adagrad' | 'adadelta' | 'adamw' | 'custom';
  learning_rate: number;
  momentum?: number;
  weight_decay: number;
  clip_norm?: number;
}

export interface DistributedConfig {
  enabled: boolean;
  workers: number;
  parameter_server: boolean;
  sync_frequency: number;
  compression: boolean;
}

export interface EvaluationConfig {
  episodes: number;
  metrics: ('return' | 'win_rate' | 'constraint_violation' | 'safety' | 'fairness' | 'robustness' | 'sample_efficiency')[];
  baseline_policies: string[];
  statistical_significance: number;
  confidence_level: number;
}

export interface DeploymentConfig {
  environment: 'staging' | 'production' | 'canary' | 'shadow';
  replicas: number;
  resources: ResourceRequirements;
  autoscaling: AutoscalingConfig;
  endpoints: EndpointConfig[];
  health_checks: HealthCheckConfig[];
  rollout: RolloutConfig;
}

export interface ResourceRequirements {
  cpu: string;
  memory: string;
  gpu?: string;
  storage: string;
}

export interface AutoscalingConfig {
  enabled: boolean;
  min_replicas: number;
  max_replicas: number;
  target_cpu: number;
  target_memory: number;
  custom_metrics: CustomMetric[];
}

export interface CustomMetric {
  name: string;
  query: string;
  target: number;
}

export interface EndpointConfig {
  name: string;
  path: string;
  protocol: 'http' | 'grpc' | 'websocket';
  authentication: 'none' | 'api_key' | 'jwt' | 'mtls' | 'oauth2';
  rate_limit: RateLimitConfig;
  timeout: number;
}

export interface RateLimitConfig {
  requests_per_second: number;
  burst: number;
}

export interface HealthCheckConfig {
  path: string;
  interval: number;
  timeout: number;
  healthy_threshold: number;
  unhealthy_threshold: number;
}

export interface RolloutConfig {
  strategy: 'blue_green' | 'canary' | 'rolling' | 'recreate';
  steps: RolloutStep[];
}

export interface RolloutStep {
  percentage: number;
  duration: string;
  metrics: string[];
  auto_promote: boolean;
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
}

@Entity('prescriptive_models')
@Index(['organizationId', 'status'])
@Index(['type', 'status'])
@Index(['createdBy'])
export class PrescriptiveModel {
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

  @Column({ type: 'enum', enum: ['decision_tree', 'random_forest', 'gradient_boosting', 'neural_network', 'reinforcement_learning', 'linear_programming', 'constraint_programming', 'markov_decision_process', 'multi_armed_bandit', 'contextual_bandit', 'evolutionary', 'simulation', 'custom'] })
  type: string;

  @Column({ type: 'enum', enum: ['draft', 'training', 'validating', 'deployed', 'monitoring', 'retired', 'failed'], default: 'draft' })
  status: string;

  @Column('jsonb')
  objective: ObjectiveFunction;

  @Column('jsonb')
  action_space: ActionSpace;

  @Column('jsonb')
  state_space: StateSpace;

  @Column('jsonb')
  reward_function: RewardFunction;

  @Column('jsonb')
  constraints: Constraint[];

  @Column('jsonb')
  training_config: TrainingConfig;

  @Column('jsonb')
  evaluation_config: EvaluationConfig;

  @Column('jsonb')
  deployment_config: DeploymentConfig;

  @Column('jsonb')
  monitoring_config: MonitoringConfig;

  @Column('jsonb', { nullable: true })
  model_weights: ModelWeights;

  @Column('jsonb', { nullable: true })
  training_history: TrainingHistoryEntry[];

  @Column('jsonb', { nullable: true })
  evaluation_results: EvaluationResults;

  @Column('jsonb', { nullable: true })
  feature_importance: FeatureImportance[];

  @Column('jsonb', { nullable: true })
  policy_visualization: PolicyVisualization;

  @Column('jsonb', { nullable: true })
  counterfactual_analysis: CounterfactualAnalysis;

  @Column('jsonb', { nullable: true })
  sensitivity_analysis: SensitivityAnalysis;

  @Column('jsonb', { nullable: true })
  robustness_analysis: RobustnessAnalysis;

  @Column('jsonb', { nullable: true })
  fairness_analysis: FairnessAnalysis;

  @Column('jsonb', { nullable: true })
  explainability: ExplainabilityReport;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('timestamp', { nullable: true })
  trained_at: Date;

  @Column('timestamp', { nullable: true })
  deployed_at: Date;

  @Column('uuid', { nullable: true })
  model_version_id: string;

  @Column('uuid', { nullable: true })
  pipeline_run_id: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface ObjectiveFunction {
  type: 'maximize' | 'minimize';
  expression: string;
  variables: string[];
  weight?: number;
}

export interface ActionSpace {
  type: 'discrete' | 'continuous' | 'hybrid';
  actions: Action[];
  constraints?: ActionConstraint[];
}

export interface Action {
  name: string;
  type: 'continuous' | 'discrete' | 'binary' | 'categorical';
  parameters: Record<string, ActionParameter>;
  constraints?: ActionConstraint[];
  cost?: number;
  reversible: boolean;
}

export interface ActionParameter {
  name: string;
  type: 'continuous' | 'discrete' | 'binary' | 'categorical';
  min?: number;
  max?: number;
  categories?: string[];
  default?: any;
}

export interface ActionConstraint {
  type: 'precondition' | 'postcondition' | 'invariant' | 'resource' | 'temporal' | 'mutual_exclusion';
  expression: string;
  severity: 'hard' | 'soft';
  penalty?: number;
}

export interface StateSpace {
  features: StateFeature[];
  transitions: StateTransition[];
  terminal_states: string[];
}

export interface StateFeature {
  name: string;
  type: 'continuous' | 'discrete' | 'binary' | 'categorical' | 'vector';
  description: string;
  range?: [number, number];
  categories?: string[];
  observable: boolean;
}

export interface StateTransition {
  from: string;
  to: string;
  action: string;
  probability: number;
  reward?: number;
}

export interface RewardFunction {
  type: 'immediate' | 'discounted' | 'average' | 'risk_sensitive' | 'multi_objective';
  expression: string;
  discount_factor?: number;
  risk_parameter?: number;
  weights?: Record<string, number>;
  baseline?: number;
}

export interface ModelWeights {
  format: 'onnx' | 'pytorch' | 'tensorflow' | 'tflite' | 'custom';
  path: string;
  hash: string;
  size: number;
  version: string;
}

export interface TrainingHistoryEntry {
  episode: number;
  step: number;
  reward: number;
  loss: number;
  epsilon: number;
  learning_rate: number;
  gradient_norm: number;
  time: Date;
  metrics: Record<string, number>;
}

export interface EvaluationResults {
  mean_reward: number;
  std_reward: number;
  min_reward: number;
  max_reward: number;
  success_rate: number;
  constraint_violation_rate: number;
  safety_score: number;
  fairness_metrics: Record<string, number>;
  robustness_score: number;
  comparison: BaselineComparison[];
}

export interface BaselineComparison {
  policy: string;
  relative_performance: number;
  statistical_significance: number;
  confidence_interval: [number, number];
}

export interface FeatureImportance {
  feature: string;
  importance: number;
  method: 'shap' | 'permutation' | 'builtin' | 'gradient' | 'attention';
}

export interface PolicyVisualization {
  type: 'heatmap' | 'decision_tree' | 'flow' | 'value_function' | 'q_function' | 'advantage';
  data: any;
  config: Record<string, any>;
}

export interface CounterfactualAnalysis {
  scenarios: CounterfactualScenario[];
  method: 'do_calculus' | 'structural' | 'potential_outcomes' | 'g_computation' | 'iptw' | 'g_estimation';
}

export interface CounterfactualScenario {
  name: string;
  intervention: Record<string, any>;
  predicted_outcome: number;
  confidence_interval: [number, number];
  causal_effect: number;
}

export interface SensitivityAnalysis {
  parameters: SensitivityParameter[];
  global_sensitivity: GlobalSensitivity;
  local_sensitivity: LocalSensitivity;
}

export interface SensitivityParameter {
  name: string;
  range: [number, number];
  current_value: number;
  impact_on_objective: number;
  elasticity: number;
}

export interface GlobalSensitivity {
  method: 'sobol' | 'morris' | 'fast' | 'delta' | 'custom';
  first_order_indices: Record<string, number>;
  total_order_indices: Record<string, number>;
  second_order_indices: Record<string, number>;
}

export interface LocalSensitivity {
  point: Record<string, number>;
  gradients: Record<string, number>;
  hessian?: number[][];
}

export interface RobustnessAnalysis {
  scenarios: RobustnessScenario[];
  worst_case_performance: number;
  average_performance: number;
  variance: number;
  cvar: number;
  stress_test_results: StressTestResult[];
}

export interface RobustnessScenario {
  name: string;
  perturbations: Record<string, number>;
  performance: number;
  constraint_violations: number;
}

export interface StressTestResult {
  scenario: string;
  performance_drop: number;
  constraint_violations: number;
  recovery_time: number;
}

export interface FairnessAnalysis {
  protected_attributes: string[];
  metrics: FairnessMetric[];
  disparities: Disparity[];
  mitigation: MitigationStrategy[];
}

export interface FairnessMetric {
  name: string;
  value: number;
  threshold: number;
  passed: boolean;
  subgroup_results: Record<string, number>;
}

export interface Disparity {
  attribute: string;
  groups: string[];
  metric: string;
  values: Record<string, number>;
  disparity_index: number;
  statistically_significant: boolean;
}

export interface MitigationStrategy {
  type: 'preprocessing' | 'in_processing' | 'postprocessing' | 'causal';
  description: string;
  effectiveness: number;
  tradeoffs: string[];
}

export interface ExplainabilityReport {
  global_explanations: GlobalExplanation[];
  local_explanations: LocalExplanation[];
  feature_interactions: FeatureInteraction[];
  decision_rules: DecisionRule[];
  counterfactual_examples: CounterfactualExample[];
}

export interface GlobalExplanation {
  method: 'shap' | 'lime' | 'permutation' | 'pdp' | 'ice' | 'ale' | 'shap_interaction' | 'tree_interpreter';
  feature_importance: FeatureImportance[];
  feature_interactions: FeatureInteraction[];
  partial_dependence: PartialDependence[];
}

export interface LocalExplanation {
  instance_id: string;
  prediction: number;
  method: string;
  feature_contributions: FeatureContribution[];
  counterfactuals: Counterfactual[];
}

export interface FeatureContribution {
  feature: string;
  value: number;
  contribution: number;
  direction: 'positive' | 'negative';
}

export interface Counterfactual {
  features: Record<string, any>;
  predicted_outcome: number;
  distance: number;
  plausibility: number;
}

export interface FeatureInteraction {
  feature_1: string;
  feature_2: string;
  interaction_strength: number;
  type: 'synergistic' | 'antagonistic' | 'independent';
}

export interface PartialDependence {
  feature: string;
  values: number[];
  predictions: number[];
  ice_curves: number[][];
}

export interface DecisionRule {
  condition: string;
  action: string;
  coverage: number;
  precision: number;
  lift: number;
}

export interface CounterfactualExample {
  original: Record<string, any>;
  counterfactual: Record<string, any>;
  predicted_change: number;
  distance: number;
  sparsity: number;
}