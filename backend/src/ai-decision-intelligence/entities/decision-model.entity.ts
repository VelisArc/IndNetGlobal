import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DecisionModelType {
  PROCUREMENT_OPTIMIZATION = 'procurement_optimization',
  INVENTORY_OPTIMIZATION = 'inventory_optimization',
  SUPPLIER_SELECTION = 'supplier_selection',
  CONTRACT_NEGOTIATION = 'contract_negotiation',
  CASH_FLOW_FORECASTING = 'cash_flow_forecasting',
  RISK_ASSESSMENT = 'risk_assessment',
  DEMAND_FORECASTING = 'demand_forecasting',
  PRICE_OPTIMIZATION = 'price_optimization',
  LOGISTICS_OPTIMIZATION = 'logistics_optimization',
  PRODUCTION_PLANNING = 'production_planning',
  WORKFORCE_OPTIMIZATION = 'workforce_optimization',
  SUSTAINABILITY_OPTIMIZATION = 'sustainability_optimization',
  CUSTOM = 'custom',
}

export enum DecisionModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  VALIDATING = 'validating',
  DEPLOYED = 'deployed',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum DecisionModelProvider {
  INTERNAL = 'internal',
  OPENAI = 'openai',
  ANTHROPIC = 'anthropic',
  AZURE_OPENAI = 'azure_openai',
  GOOGLE_VERTEX = 'google_vertex',
  AWS_BEDROCK = 'aws_bedrock',
  HUGGINGFACE = 'huggingface',
  CUSTOM = 'custom',
}

export enum InferenceMode {
  SYNC = 'sync',
  ASYNC = 'async',
  STREAMING = 'streaming',
  BATCH = 'batch',
}

export interface ModelConfig {
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  contextWindow?: number;
  systemPrompt?: string;
  responseFormat?: 'json' | 'text' | 'structured';
  reasoningEffort?: 'low' | 'medium' | 'high';
}

export interface Hyperparameters {
  learningRate?: number;
  batchSize?: number;
  epochs?: number;
  optimizer?: string;
  scheduler?: string;
  weightDecay?: number;
  dropout?: number;
  [key: string]: any;
}

export interface TrainingConfig {
  trainSplit?: number;
  valSplit?: number;
  testSplit?: number;
  seed?: number;
  earlyStopping?: {
    enabled: boolean;
    patience: number;
    minDelta: number;
    monitor: string;
    mode: 'min' | 'max';
  };
  checkpointing?: {
    enabled: boolean;
    saveFrequency: 'epoch' | 'step';
    saveTopK: number;
    monitor: string;
    mode: 'min' | 'max';
  };
  distributed?: {
    enabled: boolean;
    strategy: 'ddp' | 'fsdp' | 'deepspeed';
    numNodes: number;
    numGpusPerNode: number;
    backend: 'nccl' | 'gloo';
  };
  hardware?: {
    accelerator: 'cpu' | 'gpu' | 'tpu' | 'auto';
    numWorkers: number;
    pinMemory: boolean;
  };
  preprocessing?: {
    steps: Array<{ name: string; config: any }>;
  };
  augmentation?: {
    enabled: boolean;
    methods: string[];
    probability: number;
  };
  experimentTracking?: {
    enabled: boolean;
    platform: 'mlflow' | 'wandb' | 'tensorboard' | 'custom';
    logArtifacts: boolean;
    logModel: boolean;
  };
}

export interface DeploymentConfig {
  target: DeploymentTarget;
  inferenceMode: InferenceMode;
  replicas: number;
  autoscaling?: {
    enabled: boolean;
    minReplicas: number;
    maxReplicas: number;
    targetCPUUtilization: number;
    targetMemoryUtilization: number;
    scaleUpStabilization: number;
    scaleDownStabilization: number;
  };
  resources?: {
    cpu: string;
    memory: string;
    gpu?: string;
  };
  networking?: {
    port: number;
    protocol: 'http' | 'https' | 'grpc';
    tls: boolean;
    auth: 'api_key' | 'oauth2' | 'jwt' | 'mutual_tls' | 'none';
    cors?: {
      enabled: boolean;
      allowedOrigins: string[];
      allowedMethods: string[];
      allowedHeaders: string[];
      allowCredentials: boolean;
      maxAge: number;
    };
    rateLimit?: {
      enabled: boolean;
      requestsPerSecond: number;
      burstAllowance: number;
      keyFunc: string;
    };
  };
  security?: {
    encryptionAtRest: boolean;
    encryptionInTransit: boolean;
    compliance: string[];
    secretsManagement: 'vault' | 'kubernetes' | 'aws_secrets' | 'azure_keyvault' | 'gcp_secret_manager';
    auditLogging: boolean;
  };
  observability?: {
    metrics: boolean;
    logging: boolean;
    tracing: boolean;
    profiling: boolean;
    alerting?: {
      enabled: boolean;
      channels: string[];
      rules: Array<{ name: string; condition: string; severity: string }>;
    };
  };
  rollout?: {
    strategy: 'rolling' | 'blue_green' | 'canary' | 'recreate';
    canary?: {
      enabled: boolean;
      initialWeight: number;
      increment: number;
      interval: number;
      maxWeight: number;
      metrics: string[];
    };
    healthChecks?: {
      enabled: boolean;
      path: string;
      interval: number;
      timeout: number;
      threshold: number;
      successCodes: number[];
    };
    rollback?: {
      enabled: boolean;
      trigger: 'automatic' | 'manual';
      conditions: string[];
      timeout: number;
    };
  };
}

export enum DeploymentTarget {
  CLOUD = 'cloud',
  ON_PREM = 'on_prem',
  EDGE = 'edge',
  HYBRID = 'hybrid',
  SERVERLESS = 'serverless',
  KUBERNETES = 'kubernetes',
}

export interface MonitoringConfig {
  enabled: boolean;
  metricsCollectionInterval: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  trackLatency: boolean;
  trackThroughput: boolean;
  trackErrors: boolean;
  trackQuality: boolean;
  trackDrift?: {
    enabled: boolean;
    method: 'psi' | 'ks' | 'chi2' | 'wasserstein' | 'custom';
    threshold: number;
    referenceWindow: string;
    detectionWindow: string;
    features: string[];
  };
  trackBias?: {
    enabled: boolean;
    protectedAttributes: string[];
    metrics: string[];
    threshold: number;
  };
  customMetrics: Array<{ name: string; query: string; description: string }>;
}

export interface PricingConfig {
  model: 'per_token' | 'per_request' | 'per_hour' | 'subscription' | 'hybrid';
  inputTokenPrice?: number;
  outputTokenPrice?: number;
  requestPrice?: number;
  hourlyPrice?: number;
  currency: string;
  freeTier?: {
    enabled: boolean;
    tokensPerMonth?: number;
    requestsPerMonth?: number;
    hoursPerMonth?: number;
  };
  volumeDiscounts?: Array<{
    threshold: number;
    discountPercent: number;
  }>;
}

export interface LimitsConfig {
  maxTokensPerRequest?: number;
  maxInputLength?: number;
  maxOutputLength?: number;
  maxRequestsPerMinute?: number;
  maxRequestsPerHour?: number;
  maxRequestsPerDay?: number;
  maxConcurrentRequests?: number;
  maxBatchSize?: number;
  timeout?: number;
  contextWindow?: number;
  maxCostPerRequest?: number;
  maxCostPerDay?: number;
}

export interface ModelPermissions {
  view: string[];
  edit: string[];
  deploy: string[];
  infer: string[];
  train: string[];
  evaluate: string[];
  admin: string[];
}

export interface ModelMetadata {
  domain?: string;
  useCase?: string;
  businessValue?: string;
  stakeholders?: string[];
  dataSources?: string[];
  dependencies?: string[];
  sla?: {
    latencyP50: number;
    latencyP95: number;
    latencyP99: number;
    availability: number;
    throughput: number;
  };
  compliance?: string[];
  tags?: string[];
  version?: string;
  changelog?: Array<{ version: string; date: string; changes: string[] }>;
}

export interface ModelEvaluation {
  status: 'pending' | 'running' | 'completed' | 'failed';
  metrics: Record<string, number>;
  testSets: Array<{
    name: string;
    size: number;
    metrics: Record<string, number>;
    createdAt: Date;
  }>;
  benchmarks: Array<{
    name: string;
    dataset: string;
    metrics: Record<string, number>;
    comparedAt: Date;
  }>;
  lastEvaluatedAt?: Date;
  evaluationConfig?: any;
}

export interface AiInferenceLog {
  id: string;
  model_id: string;
  organization_id: string;
  request_id: string;
  user_id?: string;
  input: any;
  output: any;
  tokens: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  latency: {
    total: number;
    queue: number;
    prefill: number;
    decode: number;
    network: number;
  };
  status: 'success' | 'failed' | 'timeout' | 'cancelled';
  error?: {
    code: string;
    message: string;
    stage: string;
    recoverable: boolean;
  };
  metadata: Record<string, any>;
  created_at: Date;
}

export interface AiExperiment {
  id: string;
  organization_id: string;
  model_id: string;
  name: string;
  description?: string;
  config: any;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  results: {
    status: 'pending' | 'running' | 'completed' | 'failed';
    metrics: Record<string, number>;
    statisticalTests: Array<{
      name: string;
      pValue: number;
      significant: boolean;
      effectSize: number;
    }>;
  };
  artifacts: Array<{
    name: string;
    type: string;
    url: string;
    size: number;
  }>;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface AiPrompt {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  template: string;
  variables: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'array' | 'object';
    required: boolean;
    default?: any;
    description?: string;
  }>;
  version: number;
  isActive: boolean;
  tags: string[];
  category: string;
  modelId?: string;
  config?: ModelConfig;
  examples?: Array<{
    input: Record<string, any>;
    output: string;
  }>;
  evaluation?: {
    enabled: boolean;
    criteria: string[];
    testCases: Array<{ input: any; expectedOutput: any }>;
    threshold: number;
  };
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface AiAgent {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  type: 'react' | 'plan_and_execute' | 'reflexion' | 'self_ask' | 'custom';
  status: 'draft' | 'active' | 'paused' | 'deprecated';
  modelId: string;
  promptId?: string;
  tools: Array<{
    name: string;
    description: string;
    schema: any;
    handler: string;
  }>;
  memory: {
    type: 'short_term' | 'long_term' | 'episodic' | 'semantic' | 'hybrid';
    capacity: number;
    ttl: number;
    store: 'redis' | 'postgres' | 'vector' | 'custom';
    config: any;
  };
  planning: {
    enabled: boolean;
    strategy: 'react' | 'chain_of_thought' | 'tree_of_thoughts' | 'graph_of_thoughts' | 'custom';
    maxSteps: number;
    replanning: boolean;
    config: any;
  };
  reasoning: {
    enabled: boolean;
    method: 'chain_of_thought' | 'tree_of_thoughts' | 'self_consistency' | 'program_of_thoughts' | 'custom';
    config: any;
  };
  guardrails: {
    input: Array<{ name: string; config: any }>;
    output: Array<{ name: string; config: any }>;
    pii: { enabled: boolean; detect: string[]; action: 'flag' | 'redact' | 'block' };
    toxicity: { enabled: boolean; threshold: number; categories: string[]; action: 'flag' | 'block' };
    hallucination: { enabled: boolean; method: 'self_check' | 'retrieval_check' | 'consistency_check'; threshold: number; action: 'flag' | 'block' };
    custom: Array<{ name: string; config: any }>;
  };
  permissions: {
    invoke: string[];
    configure: string[];
    viewLogs: string[];
    admin: string[];
  };
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

@Entity('ai_decision_models')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'deployed_at'])
export class DecisionModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({
    name: 'type',
    type: 'enum',
    enum: DecisionModelType,
  })
  type: DecisionModelType;

  @Column({
    name: 'provider',
    type: 'enum',
    enum: DecisionModelProvider,
    default: DecisionModelProvider.INTERNAL,
  })
  provider: DecisionModelProvider;

  @Column({ name: 'model_id', length: 255, nullable: true })
  model_id: string;

  @Column({ name: 'version', length: 50, default: '1.0.0' })
  version: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: DecisionModelStatus,
    default: DecisionModelStatus.DRAFT,
  })
  status: DecisionModelStatus;

  @Column({ name: 'config', type: 'jsonb', nullable: true })
  config: ModelConfig;

  @Column({ name: 'hyperparameters', type: 'jsonb', nullable: true })
  hyperparameters: Hyperparameters;

  @Column({ name: 'training_config', type: 'jsonb', nullable: true })
  training_config: TrainingConfig;

  @Column({ name: 'deployment', type: 'jsonb', nullable: true })
  deployment: DeploymentConfig;

  @Column({ name: 'monitoring', type: 'jsonb', nullable: true })
  monitoring: MonitoringConfig;

  @Column({ name: 'pricing', type: 'jsonb', nullable: true })
  pricing: PricingConfig;

  @Column({ name: 'limits', type: 'jsonb', nullable: true })
  limits: LimitsConfig;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: ModelMetadata;

  @Column({ name: 'evaluation', type: 'jsonb', nullable: true })
  evaluation: ModelEvaluation;

  @Column({ name: 'created_by', type: 'uuid' })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updated_by: string;

  @Column({ name: 'tags', type: 'text', array: true, default: [] })
  tags: string[];

  @Column({ name: 'permissions', type: 'jsonb', nullable: true })
  permissions: ModelPermissions;

  @Column({ name: 'inference_count', type: 'bigint', default: 0 })
  inference_count: number;

  @Column({ name: 'tokens_processed', type: 'bigint', default: 0 })
  tokens_processed: number;

  @Column({ name: 'error_count', type: 'int', default: 0 })
  error_count: number;

  @Column({ name: 'last_inference_at', type: 'timestamptz', nullable: true })
  last_inference_at: Date;

  @Column({ name: 'deployed_at', type: 'timestamptz', nullable: true })
  deployed_at: Date;

  @Column({ name: 'last_error', type: 'jsonb', nullable: true })
  last_error: {
    code: string;
    message: string;
    stage: string;
    timestamp: Date;
    recoverable: boolean;
    retryCount: number;
  };

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}