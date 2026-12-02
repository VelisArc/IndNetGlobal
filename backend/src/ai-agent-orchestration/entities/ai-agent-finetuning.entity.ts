import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AiAgent } from './ai-agent.entity';

export enum FinetuningStatus {
  DRAFT = 'draft',
  PENDING = 'pending',
  PREPARING = 'preparing',
  TRAINING = 'training',
  VALIDATING = 'validating',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  DEPLOYED = 'deployed',
}

export enum FinetuningMethod {
  FULL = 'full',
  FULL_FINE_TUNING = 'full_finetuning',
  LORA = 'lora',
  QLORA = 'qlora',
  PREFIX_TUNING = 'prefix_tuning',
  P_TUNING = 'p_tuning',
  PROMPT_TUNING = 'prompt_tuning',
  ADAPTER = 'adapter',
  BITFIT = 'bitfit',
}

export enum BaseModelProvider {
  OPENAI = 'openai',
  ANTHROPIC = 'anthropic',
  HUGGINGFACE = 'huggingface',
  HUGGING_FACE = 'huggingface',
  COHERE = 'cohere',
  GOOGLE = 'google',
  AZURE = 'azure',
  AWS = 'aws',
  MISTRAL = 'mistral',
  LLAMA = 'llama',
  LOCAL = 'local',
  CUSTOM = 'custom',
}

export enum DatasetType {
  INSTRUCTION = 'instruction',
  CHAT = 'chat',
  CONVERSATION = 'conversation',
  TEXT = 'text',
  COMPLETION = 'completion',
  CLASSIFICATION = 'classification',
  QA = 'qa',
  SUMMARIZATION = 'summarization',
  TRANSLATION = 'translation',
  CODE = 'code',
  EMBEDDING = 'embedding',
  MULTIMODAL = 'multimodal',
  CUSTOM = 'custom',
}

@Entity('ai_agent_finetuning_jobs')
@Index('IDX_ai_agent_finetuning_org_status', ['organizationId', 'status'])
@Index('IDX_ai_agent_finetuning_org_agent', ['organizationId', 'agentId'])
@Index('IDX_ai_agent_finetuning_provider_model', ['provider', 'baseModel'])
export class AiAgentFinetuningJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ name: 'agent_id', type: 'uuid', nullable: true })
  agentId: string;

  @ManyToOne(() => AiAgent, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'agent_id' })
  agent: AiAgent;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: FinetuningStatus,
    default: FinetuningStatus.PENDING,
  })
  status: FinetuningStatus;

  @Column({
    type: 'simple-enum',
    enum: FinetuningMethod,
    default: FinetuningMethod.LORA,
  })
  method: FinetuningMethod;

  @Column({
    type: 'simple-enum',
    enum: BaseModelProvider,
    default: BaseModelProvider.HUGGINGFACE,
  })
  provider: BaseModelProvider;

  @Column({ name: 'base_model', length: 255 })
  baseModel: string;

  @Column({ name: 'base_model_version', length: 100, nullable: true })
  baseModelVersion: string;

  @Column({ name: 'dataset_id', type: 'uuid', nullable: true })
  datasetId?: string;

  @Column({ type: 'simple-json', default: '{}' })
  hyperparameters: {
    learningRate: number;
    batchSize: number;
    numEpochs: number;
    warmupSteps: number;
    weightDecay: number;
    maxSeqLength: number;
    gradientAccumulationSteps: number;
    optimizer: 'adamw' | 'adam' | 'sgd' | 'adafactor' | 'rmsprop';
    scheduler: 'linear' | 'cosine' | 'constant' | 'cosine_with_restarts' | 'reduce_on_plateau';
    loraRank: number;
    loraAlpha: number;
    loraDropout: number;
    targetModules: string[];
    quantization: 'none' | '4bit' | '8bit' | 'awq' | 'gptq';
    customParams: Record<string, any>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  dataset: {
    type: DatasetType;
    name: string;
    description: string;
    format: string;
    trainSplit: number;
    validationSplit: number;
    testSplit: number;
    maxSeqLength?: number;
    packing?: boolean;
    totalSamples: number;
    trainSamples: number;
    validationSamples: number;
    testSamples: number;
    dataSource: 'upload' | 'database' | 'api' | 'synthetic' | 'existing_job' | 'huggingface';
    sourceConfig: Record<string, any>;
    preprocessing: {
      tokenizer: string;
      maxLength: number;
      truncation: boolean;
      padding: 'max_length' | 'longest' | 'do_not_pad';
      addSpecialTokens: boolean;
      customPreprocessingFn: string | null;
    };
    augmentation: {
      enabled: boolean;
      methods: string[];
      config: Record<string, any>;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  compute: {
    provider: 'local' | 'aws' | 'gcp' | 'azure' | 'lambda' | 'runpod' | 'vast' | 'custom';
    instanceType: string;
    gpuCount: number;
    gpuType: string;
    cpuCount: number;
    memoryGb: number;
    storageGb: number;
    region: string;
    spotInstance: boolean;
    maxPricePerHour: number;
    distributedConfig: {
      enabled: boolean;
      strategy: 'ddp' | 'deepspeed' | 'fsdp' | 'colossalai';
      nodeCount: number;
      masterAddr: string;
      masterPort: number;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  evaluation: {
    metrics: string[];
    evalSteps: number;
    evalBatchSize: number;
    evalDataset: string | null;
    customEvalFn: string | null;
    benchmarkDatasets: string[];
    humanEvaluation: {
      enabled: boolean;
      evaluators: number;
      criteria: string[];
      instructions: string;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: {
    loggingLevel: 'debug' | 'info' | 'warn' | 'error';
    logInterval: number;
    tensorboardEnabled: boolean;
    wandbEnabled: boolean;
    mlflowEnabled: boolean;
    customMetrics: string[];
    alerting: {
      onFailure: boolean;
      onMetricThreshold: Array<{
        metric: string;
        threshold: number;
        comparison: 'gt' | 'lt' | 'eq';
        action: 'notify' | 'pause' | 'stop';
      }>;
      webhookUrls: string[];
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  deployment: {
    autoDeploy: boolean;
    targetEnvironment: 'staging' | 'production' | 'canary';
    deploymentStrategy: 'blue_green' | 'rolling' | 'canary' | 'recreate';
    healthCheckEndpoint: string;
    rollbackOnFailure: boolean;
    trafficSplit: number;
    monitoringPeriodMinutes: number;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'training_metrics' })
  trainingMetrics: {
    loss: Array<{ step: number; value: number; timestamp: string }>;
    learningRate: Array<{ step: number; value: number; timestamp: string }>;
    gradNorm: Array<{ step: number; value: number; timestamp: string }>;
    evalLoss: Array<{ step: number; value: number; timestamp: string }>;
    evalMetrics: Array<{ step: number; metrics: Record<string, number>; timestamp: string }>;
    throughput: Array<{ step: number; samplesPerSec: number; timestamp: string }>;
    gpuMemory: Array<{ step: number; allocated: number; reserved: number; timestamp: string }>;
    gpuUtilization: Array<{ step: number; utilization: number; timestamp: string }>;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'final_metrics' })
  finalMetrics: {
    trainLoss: number;
    evalLoss: number;
    evalAccuracy: number;
    evalF1: number;
    perplexity: number;
    bleuScore: number;
    rougeScores: Record<string, number>;
    customMetrics: Record<string, number>;
    benchmarkResults: Record<string, Record<string, number>>;
    humanEvalResults: Record<string, number> | null;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'cost_tracking' })
  costTracking: {
    estimatedCostUsd: number;
    actualCostUsd: number;
    computeCostUsd: number;
    storageCostUsd: number;
    networkCostUsd: number;
    currency: string;
    billingDetails: Record<string, any>;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'artifacts' })
  artifacts: {
    modelPath: string | null;
    tokenizerPath: string | null;
    configPath: string | null;
    adapterPath: string | null;
    mergedModelPath: string | null;
    quantizedModelPath: string | null;
    onnxPath: string | null;
    tensorrtPath: string | null;
    checkpointPaths: string[];
    logPath: string | null;
    tensorboardPath: string | null;
    wandbRunUrl: string | null;
    mlflowRunId: string | null;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'error_details' })
  errorDetails: {
    message: string | null;
    stack: string | null;
    stage: string | null;
    recoverable: boolean;
    retryCount: number;
    lastRetryAt: string | null;
  };

  @Column({ type: 'int', default: 1, name: 'version' })
  version: number;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0, name: 'current_epoch' })
  currentEpoch: number;

  @Column({ type: 'int', default: 0, name: 'current_step' })
  currentStep: number;

  @Column({ type: 'int', default: 0, name: 'total_steps' })
  totalSteps: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0, name: 'progress_percent' })
  progressPercent: number;

  @Column({ type: Date, nullable: true, name: 'started_at' })
  startedAt: Date;

  @Column({ type: Date, nullable: true, name: 'completed_at' })
  completedAt: Date;

  @Column({ type: Date, nullable: true, name: 'deployed_at' })
  deployedAt: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @OneToMany(() => AiAgentFinetuningDataset, (dataset) => dataset.job)
  datasets: AiAgentFinetuningDataset[];

  @OneToMany(() => AiAgentFinetuningEvaluation, (evaluation) => evaluation.job)
  evaluations: AiAgentFinetuningEvaluation[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_agent_finetuning_datasets')
@Index('IDX_ai_agent_finetuning_datasets_job', ['jobId'])
@Index('IDX_ai_agent_finetuning_datasets_type', ['type'])
export class AiAgentFinetuningDataset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'job_id', type: 'uuid', nullable: true })
  jobId?: string | null;

  @ManyToOne(() => AiAgentFinetuningJob, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'job_id' })
  job: AiAgentFinetuningJob;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: DatasetType,
  })
  type: DatasetType;

  @Column({ type: 'simple-json', default: '{}' })
  stats: {
    totalSamples: number;
    trainSamples: number;
    validationSamples: number;
    testSamples: number;
    avgInputLength: number;
    avgOutputLength: number;
    uniqueTokens: number;
    languages: string[];
    domains: string[];
    qualityScore: number;
    duplicationRate: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  schema: {
    fields: Array<{
      name: string;
      type: 'string' | 'number' | 'boolean' | 'array' | 'object';
      required: boolean;
      description: string;
    }>;
    inputField: string;
    outputField: string;
    instructionField: string | null;
    systemField: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  preprocessing: {
    steps: Array<{
      name: string;
      type: 'filter' | 'transform' | 'augment' | 'deduplicate' | 'tokenize';
      config: Record<string, any>;
      order: number;
    }>;
    tokenizer: string;
    vocabularySize: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  storage: {
    provider: 'local' | 's3' | 'gcs' | 'azure' | 'huggingface';
    bucket: string;
    path: string;
    format: 'jsonl' | 'parquet' | 'arrow' | 'csv';
    compressed: boolean;
    encryption: boolean;
    sizeBytes: number;
    checksum: string;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'quality_metrics' })
  qualityMetrics: {
    completeness: number;
    consistency: number;
    accuracy: number;
    relevance: number;
    diversity: number;
    toxicityScore: number;
    piiDetected: boolean;
    biasMetrics: Record<string, number>;
  };

  @Column({ type: 'int', default: 1, name: 'version' })
  version: number;

  @Column({ type: 'boolean', default: false, name: 'is_active' })
  isActive: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_agent_finetuning_evaluations')
@Index('IDX_ai_agent_finetuning_evals_job', ['jobId'])
@Index('IDX_ai_agent_finetuning_evals_type', ['evaluationType'])
export class AiAgentFinetuningEvaluation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'job_id', type: 'uuid' })
  jobId: string;

  @ManyToOne(() => AiAgentFinetuningJob, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'job_id' })
  job: AiAgentFinetuningJob;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'evaluation_type', length: 100 })
  evaluationType: string;

  @Column({ name: 'dataset_name', length: 255, nullable: true })
  datasetName: string;

  @Column({ type: 'simple-json', default: '{}' })
  metrics: Record<string, number>;

  @Column({ type: 'simple-json', default: '[]' })
  perSampleResults: Array<{
    input: string;
    expected: string;
    predicted: string;
    scores: Record<string, number>;
    passed: boolean;
    metadata: Record<string, any>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  aggregatedResults: {
    mean: Record<string, number>;
    median: Record<string, number>;
    std: Record<string, number>;
    min: Record<string, number>;
    max: Record<string, number>;
    percentiles: Record<string, Record<string, number>>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  comparison: {
    baselineJobId: string | null;
    baselineMetrics: Record<string, number> | null;
    improvements: Record<string, number>;
    regressions: Record<string, number>;
    significanceTests: Record<string, { pValue: number; significant: boolean }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'completed_at' })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('ai_agent_model_registry')
@Index('IDX_ai_agent_model_registry_org', ['organizationId'])
@Index('IDX_ai_agent_model_registry_name_version', ['name', 'version'])
@Index('IDX_ai_agent_model_registry_status', ['status'])
export class AiAgentModelRegistry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ name: 'finetuning_job_id', type: 'uuid', nullable: true })
  finetuningJobId: string;

  @ManyToOne(() => AiAgentFinetuningJob, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'finetuning_job_id' })
  finetuningJob: AiAgentFinetuningJob;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 100 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: BaseModelProvider,
  })
  provider: BaseModelProvider;

  @Column({ name: 'base_model', length: 255 })
  baseModel: string;

  @Column({ name: 'model_type', length: 100 })
  modelType: string;

  @Column({
    type: 'simple-enum',
    enum: ['draft', 'staging', 'production', 'archived', 'deprecated'],
    default: 'draft',
  })
  status: string;

  @Column({ type: 'simple-json', default: '{}' })
  modelConfig: {
    architecture: string;
    parameters: number;
    contextLength: number;
    vocabularySize: number;
    quantization: string;
    dtype: string;
    framework: string;
    frameworkVersion: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  artifacts: {
    modelPath: string;
    tokenizerPath: string;
    configPath: string;
    adapterPath: string | null;
    mergedModelPath: string | null;
    quantizedModelPath: string | null;
    onnxPath: string | null;
    tensorrtPath: string | null;
    sizeBytes: number;
    checksum: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    latencyMs: { p50: number; p95: number; p99: number };
    throughput: number;
    memoryUsage: number;
    gpuUtilization: number;
    accuracy: number;
    benchmarkScores: Record<string, number>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  deployment: {
    endpoint: string | null;
    environment: string | null;
    deployedAt?: string | null;
    replicas: number;
    autoScaling: boolean;
    minReplicas: number;
    maxReplicas: number;
    targetUtilization: number;
    healthCheckPath: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  governance: {
    approvedBy: string | null;
    approvedAt: string | null;
    complianceChecks: Array<{
      name: string;
      passed: boolean;
      details: Record<string, any>;
      checkedAt: string;
    }>;
    dataLineage: Record<string, any>;
    modelCard: {
      intendedUse: string;
      limitations: string;
      ethicalConsiderations: string;
      trainingData: string;
      evaluationData: string;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    avgLatencyMs: number;
    totalCostUsd: number;
    uniqueUsers: number;
    lastUsedAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'deployed_at' })
  deployedAt: Date;

  @Column({ type: Date, nullable: true, name: 'archived_at' })
  archivedAt: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_agent_prompt_templates')
@Index('IDX_ai_agent_prompt_templates_org', ['organizationId'])
@Index('IDX_ai_agent_prompt_templates_category', ['category'])
@Index('IDX_ai_agent_prompt_templates_public', ['isPublic'])
export class AiAgentPromptTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  category: string;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'text' })
  template: string;

  @Column({ type: 'simple-json', default: '[]' })
  variables: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'array' | 'object';
    description: string;
    required: boolean;
    defaultValue: any;
    validation: {
      pattern: string | null;
      minLength: number | null;
      maxLength: number | null;
      enum: string[] | null;
      customValidator: string | null;
    };
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  modelConfig: {
    model: string;
    temperature: number;
    maxTokens: number;
    topP: number;
    frequencyPenalty: number;
    presencePenalty: number;
    stopSequences: string[];
  };

  @Column({ type: 'simple-json', default: '[]' })
  examples: Array<{
    input: Record<string, any>;
    output: string;
    description: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  evaluation: {
    testCases: Array<{
      input: Record<string, any>;
      expectedOutput: string;
      criteria: string[];
    }>;
    metrics: Record<string, number>;
    lastEvaluatedAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  guardrails: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 1, name: 'version' })
  version: number;

  @Column({ type: 'boolean', default: false, name: 'is_public' })
  isPublic: boolean;

  @Column({ type: 'int', default: 0, name: 'usage_count' })
  usageCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0, name: 'rating' })
  rating: number;

  @Column({ type: 'int', default: 0, name: 'review_count' })
  reviewCount: number;

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive: boolean;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
