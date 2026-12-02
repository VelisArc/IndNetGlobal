import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ModelType {
  LLM = 'llm',
  EMBEDDING = 'embedding',
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  CLUSTERING = 'clustering',
  ANOMALY_DETECTION = 'anomaly_detection',
  FORECASTING = 'forecasting',
  RECOMMENDATION = 'recommendation',
  NER = 'ner',
  SENTIMENT = 'sentiment',
  SUMMARIZATION = 'summarization',
  TRANSLATION = 'translation',
  SPEECH_TO_TEXT = 'speech_to_text',
  TEXT_TO_SPEECH = 'text_to_speech',
  IMAGE_CLASSIFICATION = 'image_classification',
  OBJECT_DETECTION = 'object_detection',
  OCR = 'ocr',
  CUSTOM = 'custom',
}

export enum ModelProvider {
  OPENAI = 'openai',
  ANTHROPIC = 'anthropic',
  GOOGLE = 'google',
  AZURE_OPENAI = 'azure_openai',
  AWS_BEDROCK = 'aws_bedrock',
  HUGGINGFACE = 'huggingface',
  COHERE = 'cohere',
  MISTRAL = 'mistral',
  LLAMA = 'llama',
  LOCAL = 'local',
  CUSTOM = 'custom',
}

export enum ModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  READY = 'ready',
  DEPLOYED = 'deployed',
  DEPRECATED = 'deprecated',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export enum DeploymentTarget {
  CLOUD = 'cloud',
  EDGE = 'edge',
  ON_PREMISE = 'on_premise',
  HYBRID = 'hybrid',
  SERVERLESS = 'serverless',
}

export enum InferenceMode {
  SYNC = 'sync',
  ASYNC = 'async',
  BATCH = 'batch',
  STREAMING = 'streaming',
}

@Entity('ai_models')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'provider'])
@Index(['organization_id', 'created_by'])
export class AiModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: ModelType })
  type: ModelType;

  @Column({ type: 'simple-enum', enum: ModelProvider })
  provider: ModelProvider;

  @Column({ type: 'simple-enum', enum: ModelStatus, default: ModelStatus.DRAFT })
  status: ModelStatus;

  @Column({ length: 255, nullable: true })
  model_id: string;

  @Column({ length: 255, nullable: true })
  version: string;

  @Column({ type: 'simple-json', default: '{}' })
  config: ModelConfig;

  @Column({ type: 'simple-json', default: '{}' })
  hyperparameters: Hyperparameters;

  @Column({ type: 'simple-json', default: '{}' })
  training_config: TrainingConfig;

  @Column({ type: 'simple-json', default: '{}' })
  deployment: DeploymentConfig;

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: MonitoringConfig;

  @Column({ type: 'simple-json', default: '{}' })
  pricing: PricingConfig;

  @Column({ type: 'simple-json', default: '{}' })
  limits: LimitsConfig;

  @Column({ type: 'simple-json', default: '{}' })
  evaluation: EvaluationResult;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: ModelMetadata;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @Column({ type: 'simple-json', default: '{}' })
  tags: string[];

  @Column({ type: 'simple-json', default: '{}' })
  permissions: {
    view: string[];
    edit: string[];
    deploy: string[];
    infer: string[];
    admin: string[];
  };

  @Column({ type: 'int', default: 0 })
  inference_count: number;

  @Column({ type: 'bigint', default: 0 })
  tokens_processed: number;

  @Column({ type: 'int', default: 0 })
  error_count: number;

  @Column({ type: Date, nullable: true })
  last_inference_at: Date;

  @Column({ type: Date, nullable: true })
  deployed_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  last_error: ModelError;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

}

export interface ModelConfig {
  // LLM Config
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  topK?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  stopSequences?: string[];
  systemPrompt?: string;
  contextWindow?: number;

  // Embedding Config
  dimensions?: number;
  normalize?: boolean;

  // Classification/Regression Config
  numClasses?: number;
  classLabels?: string[];
  threshold?: number;

  // Forecasting Config
  horizon?: number;
  frequency?: string;
  seasonality?: number;

  // Custom Config
  customConfig?: Record<string, any>;
}

export interface Hyperparameters {
  learningRate?: number;
  batchSize?: number;
  epochs?: number;
  optimizer?: 'adam' | 'sgd' | 'adamw' | 'rmsprop';
  scheduler?: 'cosine' | 'linear' | 'constant' | 'reduce_on_plateau';
  weightDecay?: number;
  dropout?: number;
  hiddenLayers?: number[];
  activation?: 'relu' | 'gelu' | 'tanh' | 'sigmoid';
  customHyperparams?: Record<string, any>;
}

export interface TrainingConfig {
  datasetId?: string;
  trainSplit: number;
  valSplit: number;
  testSplit: number;
  seed: number;
  earlyStopping: EarlyStoppingConfig;
  checkpointing: CheckpointConfig;
  distributed: DistributedTrainingConfig;
  hardware: HardwareConfig;
  preprocessing: PreprocessingConfig;
  augmentation: AugmentationConfig;
  experimentTracking: ExperimentTrackingConfig;
}

export interface EarlyStoppingConfig {
  enabled: boolean;
  patience: number;
  minDelta: number;
  monitor: 'val_loss' | 'val_accuracy' | 'val_f1' | 'custom';
  mode: 'min' | 'max';
}

export interface CheckpointConfig {
  enabled: boolean;
  saveFrequency: 'epoch' | 'step' | 'time';
  saveTopK: number;
  monitor: string;
  mode: 'min' | 'max';
}

export interface DistributedTrainingConfig {
  enabled: boolean;
  strategy: 'ddp' | 'fsdp' | 'deepspeed' | 'horovod' | 'parameter_server';
  numNodes: number;
  numGpusPerNode: number;
  backend: 'nccl' | 'gloo' | 'mpi';
}

export interface HardwareConfig {
  accelerator: 'cpu' | 'gpu' | 'tpu' | 'auto';
  gpuType?: string;
  memoryGB?: number;
  numWorkers: number;
  pinMemory: boolean;
}

export interface PreprocessingConfig {
  steps: PreprocessingStep[];
  tokenizer?: TokenizerConfig;
  featureEngineering?: FeatureEngineeringConfig;
}

export interface PreprocessingStep {
  name: string;
  type: 'normalize' | 'standardize' | 'encode' | 'tokenize' | 'pad' | 'truncate' | 'augment' | 'custom';
  config: Record<string, any>;
  order: number;
}

export interface TokenizerConfig {
  type: 'wordpiece' | 'bpe' | 'sentencepiece' | 'char' | 'word' | 'custom';
  vocabSize: number;
  maxLength: number;
  padding: 'max_length' | 'longest' | 'do_not_pad';
  truncation: boolean;
  specialTokens: Record<string, string>;
}

export interface FeatureEngineeringConfig {
  enabled: boolean;
  methods: ('pca' | 'lda' | 'tsne' | 'umap' | 'autoencoder' | 'custom')[];
  targetDimensions?: number;
}

export interface AugmentationConfig {
  enabled: boolean;
  methods: ('back_translation' | 'synonym_replacement' | 'random_insertion' | 'random_deletion' | 'random_swap' | 'noise_injection' | 'custom')[];
  probability: number;
}

export interface ExperimentTrackingConfig {
  enabled: boolean;
  platform: 'mlflow' | 'wandb' | 'neptune' | 'comet' | 'tensorboard' | 'custom';
  projectName?: string;
  experimentName?: string;
  tags?: Record<string, string>;
  logArtifacts: boolean;
  logModel: boolean;
}

export interface DeploymentConfig {
  target: DeploymentTarget;
  inferenceMode: InferenceMode;
  replicas: number;
  autoscaling: AutoscalingConfig;
  resources: ResourceConfig;
  networking: NetworkingConfig;
  security: SecurityConfig;
  observability: ObservabilityConfig;
  rollout: RolloutConfig;
}

export interface AutoscalingConfig {
  enabled: boolean;
  minReplicas: number;
  maxReplicas: number;
  targetCPUUtilization: number;
  targetMemoryUtilization: number;
  targetRequestLatency?: number;
  scaleUpStabilization: number;
  scaleDownStabilization: number;
  customMetrics?: CustomMetric[];
}

export interface CustomMetric {
  name: string;
  target: number;
  type: 'utilization' | 'queue_length' | 'latency' | 'error_rate';
}

export interface ResourceConfig {
  cpu: string;
  memory: string;
  gpu?: string;
  gpuMemory?: string;
  ephemeralStorage?: string;
}

export interface NetworkingConfig {
  port: number;
  protocol: 'http' | 'grpc' | 'both';
  tls: boolean;
  auth: 'none' | 'api_key' | 'jwt' | 'mutual_tls' | 'custom';
  cors: CorsConfig;
  rateLimit: RateLimitConfig;
}

export interface CorsConfig {
  enabled: boolean;
  allowedOrigins: string[];
  allowedMethods: string[];
  allowedHeaders: string[];
  allowCredentials: boolean;
  maxAge: number;
}

export interface RateLimitConfig {
  enabled: boolean;
  requestsPerSecond: number;
  burstAllowance: number;
  keyFunc: 'ip' | 'api_key' | 'user' | 'custom';
}

export interface SecurityConfig {
  encryptionAtRest: boolean;
  encryptionInTransit: boolean;
  dataResidency?: string[];
  compliance: ('gdpr' | 'hipaa' | 'sox' | 'pci_dss' | 'iso27001' | 'custom')[];
  secretsManagement: 'vault' | 'kms' | 'env' | 'custom';
  auditLogging: boolean;
}

export interface ObservabilityConfig {
  metrics: boolean;
  logging: boolean;
  tracing: boolean;
  profiling: boolean;
  alerting: AlertingConfig;
  dashboardUrl?: string;
}

export interface AlertingConfig {
  enabled: boolean;
  channels: ('email' | 'slack' | 'pagerduty' | 'webhook' | 'custom')[];
  rules: AlertRule[];
}

export interface AlertRule {
  name: string;
  metric: string;
  condition: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'ne';
  threshold: number;
  window: string;
  severity: 'info' | 'warning' | 'critical';
  cooldown: number;
}

export interface RolloutConfig {
  strategy: 'blue_green' | 'canary' | 'rolling' | 'recreate';
  canary: CanaryConfig;
  healthChecks: HealthCheckConfig;
  rollback: RollbackConfig;
}

export interface CanaryConfig {
  enabled: boolean;
  initialWeight: number;
  increment: number;
  interval: number;
  maxWeight: number;
  metrics: string[];
}

export interface HealthCheckConfig {
  enabled: boolean;
  path: string;
  interval: number;
  timeout: number;
  threshold: number;
  successCodes: number[];
}

export interface RollbackConfig {
  enabled: boolean;
  trigger: 'automatic' | 'manual';
  conditions: RollbackCondition[];
  timeout: number;
}

export interface RollbackCondition {
  metric: string;
  threshold: number;
  window: string;
}

export interface MonitoringConfig {
  enabled: boolean;
  metricsCollectionInterval: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  trackLatency: boolean;
  trackThroughput: boolean;
  trackErrors: boolean;
  trackQuality: boolean;
  trackDrift: DriftDetectionConfig;
  trackBias: BiasDetectionConfig;
  customMetrics: CustomMonitoringMetric[];
}

export interface DriftDetectionConfig {
  enabled: boolean;
  method: 'ks_test' | 'psi' | 'wasserstein' | 'custom';
  threshold: number;
  referenceWindow: string;
  detectionWindow: string;
  features: string[];
}

export interface BiasDetectionConfig {
  enabled: boolean;
  protectedAttributes: string[];
  metrics: ('demographic_parity' | 'equal_opportunity' | 'equalized_odds' | 'calibration' | 'custom')[];
  threshold: number;
}

export interface CustomMonitoringMetric {
  name: string;
  type: 'counter' | 'gauge' | 'histogram' | 'summary';
  description: string;
  labels: string[];
}

export interface PricingConfig {
  model: 'per_token' | 'per_request' | 'per_second' | 'subscription' | 'custom';
  inputTokenPrice?: number;
  outputTokenPrice?: number;
  requestPrice?: number;
  secondPrice?: number;
  subscriptionPrice?: number;
  currency: string;
  freeTier?: FreeTierConfig;
  volumeDiscounts?: VolumeDiscount[];
}

export interface FreeTierConfig {
  enabled: boolean;
  tokensPerMonth?: number;
  requestsPerMonth?: number;
  secondsPerMonth?: number;
}

export interface VolumeDiscount {
  threshold: number;
  discountPercent: number;
}

export interface LimitsConfig {
  maxTokensPerRequest: number;
  maxRequestsPerMinute: number;
  maxRequestsPerHour: number;
  maxRequestsPerDay: number;
  maxConcurrentRequests: number;
  maxBatchSize: number;
  maxInputLength: number;
  maxOutputLength: number;
  timeout: number;
  contextWindow: number;
}

export interface EvaluationResult {
  status: 'pending' | 'running' | 'completed' | 'failed';
  metrics: EvaluationMetrics;
  testSets: TestSetResult[];
  benchmarks: BenchmarkResult[];
  lastEvaluatedAt?: Date;
  evaluator?: string;
}

export interface EvaluationMetrics {
  accuracy?: number;
  precision?: number;
  recall?: number;
  f1?: number;
  auc?: number;
  perplexity?: number;
  bleu?: number;
  rouge?: number;
  bertScore?: number;
  mse?: number;
  mae?: number;
  rmse?: number;
  r2?: number;
  customMetrics?: Record<string, number>;
}

export interface TestSetResult {
  name: string;
  size: number;
  metrics: EvaluationMetrics;
  predictions?: any[];
  groundTruth?: any[];
  confusionMatrix?: number[][];
  classificationReport?: string;
}

export interface BenchmarkResult {
  benchmark: string;
  score: number;
  percentile?: number;
  details?: Record<string, any>;
}

export interface ModelMetadata {
  framework?: 'pytorch' | 'tensorflow' | 'jax' | 'onnx' | 'custom';
  frameworkVersion?: string;
  cudaVersion?: string;
  pythonVersion?: string;
  dependencies?: Record<string, string>;
  modelSize?: number;
  modelFormat?: 'pytorch' | 'onnx' | 'tensorflow' | 'tensorrt' | 'gguf' | 'custom';
  quantization?: 'none' | 'int8' | 'int4' | 'fp16' | 'bf16' | 'awq' | 'gptq';
  architecture?: string;
  numParameters?: number;
  numLayers?: number;
  hiddenSize?: number;
  attentionHeads?: number;
  vocabSize?: number;
  maxSequenceLength?: number;
  license?: string;
  paperReference?: string;
  githubUrl?: string;
  huggingfaceUrl?: string;
  customMetadata?: Record<string, any>;
}

export interface ModelError {
  code: string;
  message: string;
  stage: 'training' | 'deployment' | 'inference' | 'evaluation' | 'monitoring';
  details?: any;
  timestamp: Date;
  recoverable: boolean;
  retryCount: number;
}

export interface AiInferenceLog {
  id: string;
  model_id: string;
  model?: AiModel;
  organization_id: string;
  request_id: string;
  user_id?: string;
  input: any;
  output: any;
  tokens: TokenUsage;
  latency: LatencyBreakdown;
  status: 'success' | 'failed' | 'timeout' | 'cancelled';
  error?: InferenceError;
  metadata: Record<string, any>;
  created_at: Date;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cachedTokens?: number;
}

export interface LatencyBreakdown {
  total: number;
  queue: number;
  prefill: number;
  decode: number;
  network: number;
}

export interface InferenceError {
  code: string;
  message: string;
  stage: 'preprocessing' | 'inference' | 'postprocessing' | 'validation';
  recoverable: boolean;
}

export interface AiExperiment {
  id: string;
  model_id: string;
  model?: AiModel;
  organization_id: string;
  name: string;
  description?: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  config: ExperimentConfig;
  results: ExperimentResult;
  artifacts: ExperimentArtifact[];
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface ExperimentConfig {
  hypothesis: string;
  variables: ExperimentVariable[];
  controlGroup: ExperimentGroup;
  treatmentGroups: ExperimentGroup[];
  sampleSize: number;
  duration: number;
  significanceLevel: number;
  power: number;
  metrics: string[];
}

export interface ExperimentVariable {
  name: string;
  type: 'categorical' | 'continuous' | 'boolean';
  values: any[];
  description?: string;
}

export interface ExperimentGroup {
  name: string;
  description?: string;
  config: Record<string, any>;
  allocation: number;
}

export interface ExperimentResult {
  status: 'pending' | 'running' | 'completed' | 'inconclusive';
  metrics: Record<string, GroupMetric[]>;
  statisticalTests: StatisticalTest[];
  conclusion?: string;
  confidenceInterval?: number;
  pValue?: number;
  effectSize?: number;
}

export interface GroupMetric {
  groupName: string;
  mean: number;
  std: number;
  median: number;
  min: number;
  max: number;
  count: number;
}

export interface StatisticalTest {
  test: string;
  metric: string;
  statistic: number;
  pValue: number;
  significant: boolean;
  interpretation: string;
}

export interface ExperimentArtifact {
  name: string;
  type: 'model' | 'dataset' | 'plot' | 'report' | 'log' | 'config' | 'custom';
  url: string;
  size: number;
  metadata?: Record<string, any>;
}

export interface AiPrompt {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  template: string;
  variables: PromptVariable[];
  version: number;
  isActive: boolean;
  tags: string[];
  category: string;
  modelId?: string;
  config: PromptConfig;
  examples: PromptExample[];
  evaluation: PromptEvaluation;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface PromptVariable {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  required: boolean;
  defaultValue?: any;
  description?: string;
  validation?: ValidationRule;
}

export interface ValidationRule {
  type: 'required' | 'min_length' | 'max_length' | 'pattern' | 'enum' | 'custom';
  config: Record<string, any>;
  message?: string;
}

export interface PromptConfig {
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  stopSequences?: string[];
  systemPrompt?: string;
  fewShotExamples?: PromptExample[];
}

export interface PromptExample {
  input: Record<string, any>;
  output: string;
  description?: string;
}

export interface PromptEvaluation {
  enabled: boolean;
  criteria: EvaluationCriterion[];
  testCases: PromptTestCase[];
  threshold: number;
}

export interface EvaluationCriterion {
  name: string;
  type: 'exact_match' | 'contains' | 'regex' | 'semantic_similarity' | 'llm_judge' | 'custom';
  config: Record<string, any>;
  weight: number;
}

export interface PromptTestCase {
  input: Record<string, any>;
  expectedOutput: string;
  description?: string;
  tags?: string[];
}

export interface AiAgent {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  type: 'conversational' | 'task' | 'workflow' | 'research' | 'coding' | 'analysis' | 'custom';
  status: 'draft' | 'active' | 'inactive' | 'deprecated';
  modelId: string;
  promptId?: string;
  tools: AgentTool[];
  memory: AgentMemory;
  planning: AgentPlanning;
  reasoning: AgentReasoning;
  guardrails: AgentGuardrails;
  permissions: AgentPermissions;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface AgentTool {
  id: string;
  name: string;
  description: string;
  type: 'function' | 'api' | 'database' | 'search' | 'code' | 'file' | 'custom';
  config: Record<string, any>;
  parameters: ToolParameter[];
  required: boolean;
  timeout: number;
  retries: number;
}

export interface ToolParameter {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  required: boolean;
  description?: string;
  defaultValue?: any;
}

export interface AgentMemory {
  type: 'short_term' | 'long_term' | 'episodic' | 'semantic' | 'hybrid';
  capacity: number;
  ttl: number;
  store: 'redis' | 'vector_db' | 'database' | 'custom';
  config: Record<string, any>;
}

export interface AgentPlanning {
  enabled: boolean;
  strategy: 'react' | 'plan_and_execute' | 'tree_of_thought' | 'graph_of_thought' | 'custom';
  maxSteps: number;
  replanning: boolean;
  config: Record<string, any>;
}

export interface AgentReasoning {
  enabled: boolean;
  method: 'chain_of_thought' | 'self_consistency' | 'tree_of_thought' | 'reflexion' | 'custom';
  config: Record<string, any>;
}

export interface AgentGuardrails {
  input: GuardrailRule[];
  output: GuardrailRule[];
  pii: PIIGuardrail;
  toxicity: ToxicityGuardrail;
  hallucination: HallucinationGuardrail;
  custom: CustomGuardrail[];
}

export interface GuardrailRule {
  id: string;
  name: string;
  type: 'block' | 'flag' | 'transform' | 'redirect';
  condition: GuardrailCondition;
  action: GuardrailAction;
  enabled: boolean;
}

export interface GuardrailCondition {
  type: 'regex' | 'keyword' | 'semantic' | 'pii' | 'toxicity' | 'custom';
  config: Record<string, any>;
}

export interface GuardrailAction {
  type: 'block' | 'flag' | 'replace' | 'truncate' | 'custom';
  config: Record<string, any>;
}

export interface PIIGuardrail {
  enabled: boolean;
  detect: ('ssn' | 'credit_card' | 'email' | 'phone' | 'address' | 'name' | 'ip' | 'custom')[];
  action: 'mask' | 'block' | 'flag';
  customPatterns?: CustomPattern[];
}

export interface ToxicityGuardrail {
  enabled: boolean;
  threshold: number;
  categories: ('hate' | 'harassment' | 'violence' | 'sexual' | 'self_harm' | 'custom')[];
  action: 'block' | 'flag' | 'transform';
}

export interface HallucinationGuardrail {
  enabled: boolean;
  method: 'self_check' | 'retrieval_check' | 'consistency_check' | 'custom';
  threshold: number;
  action: 'block' | 'flag' | 'cite_sources';
}

export interface CustomPattern {
  name: string;
  pattern: string;
  type: 'regex' | 'keyword_list';
  action: 'mask' | 'block' | 'flag';
}

export interface CustomGuardrail {
  id: string;
  name: string;
  type: 'input' | 'output';
  logic: string;
  action: 'block' | 'flag' | 'transform';
  enabled: boolean;
}

export interface AgentPermissions {
  invoke: string[];
  configure: string[];
  viewLogs: string[];
  admin: string[];
}