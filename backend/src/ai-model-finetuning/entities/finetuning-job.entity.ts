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

export enum FinetuningStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  PREPARING_DATA = 'preparing_data',
  TRAINING = 'training',
  VALIDATING = 'validating',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum FinetuningMethod {
  FULL_FINETUNING = 'full_finetuning',
  LORA = 'lora',
  QLORA = 'qlora',
  PREFIX_TUNING = 'prefix_tuning',
  PROMPT_TUNING = 'prompt_tuning',
  ADAPTERS = 'adapters',
  BITFIT = 'bitfit',
  IA3 = 'ia3',
  PROMPT_TUNING_V2 = 'prompt_tuning_v2',
  CUSTOM = 'custom',
}

export enum ModelArchitecture {
  LLAMA = 'llama',
  MISTRAL = 'mistral',
  FALCON = 'falcon',
  GPT_NEOX = 'gpt_neox',
  BLOOM = 'bloom',
  BERT = 'bert',
  ROBERTA = 'roberta',
  T5 = 't5',
  FLAN_T5 = 'flan_t5',
  CODE_LLAMA = 'code_llama',
  STAR_CODER = 'star_coder',
  MPT = 'mpt',
  CUSTOM = 'custom',
}

export enum DatasetFormat {
  ALPACA = 'alpaca',
  SHAREGPT = 'sharegpt',
  OPENAI_CHAT = 'openai_chat',
  COMPLETION = 'completion',
  INSTRUCTION = 'instruction',
  PREFERENCE = 'preference',
  DPO = 'dpo',
  CUSTOM = 'custom',
}

@Entity('finetuning_jobs')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'baseModelId'])
@Index(['organizationId', 'createdBy'])
@Index(['status', 'createdAt'])
export class FinetuningJobEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'base_model_id', type: 'uuid' })
  baseModelId: string;

  @ManyToOne(() => ModelEntity)
  @JoinColumn({ name: 'base_model_id' })
  baseModel: ModelEntity;

  @Column({ name: 'base_model_name', length: 255 })
  baseModelName: string;

  @Column({ name: 'architecture', type: 'simple-enum', enum: ModelArchitecture })
  architecture: ModelArchitecture;

  @Column({ name: 'method', type: 'simple-enum', enum: FinetuningMethod })
  method: FinetuningMethod;

  @Column({ name: 'method_config', type: 'simple-json' })
  methodConfig: {
    rank?: number;
    alpha?: number;
    dropout?: number;
    targetModules?: string[];
    numVirtualTokens?: number;
    adapterSize?: number;
    scaling?: number;
    initMethod?: string;
    [key: string]: any;
  };

  @Column({ name: 'dataset_id', type: 'uuid', nullable: true })
  datasetId: string;

  @Column({ name: 'dataset_name', length: 255 })
  datasetName: string;

  @Column({ name: 'dataset_format', type: 'simple-enum', enum: DatasetFormat })
  datasetFormat: DatasetFormat;

  @Column({ name: 'dataset_config', type: 'simple-json', nullable: true })
  datasetConfig: {
    trainSplit?: number;
    valSplit?: number;
    testSplit?: number;
    maxSeqLength?: number;
    packing?: boolean;
    template?: string;
    systemPrompt?: string;
    [key: string]: any;
  };

  @Column({ name: 'training_config', type: 'simple-json' })
  trainingConfig: {
    numEpochs: number;
    batchSize: number;
    gradientAccumulationSteps: number;
    learningRate: number;
    lrScheduler: 'constant' | 'linear' | 'cosine' | 'cosine_with_restarts' | 'polynomial';
    warmupSteps: number;
    warmupRatio: number;
    weightDecay: number;
    maxGradNorm: number;
    optimizer: 'adamw' | 'adamw_8bit' | 'adamw_bnb' | 'sgd' | 'adafactor';
    bf16: boolean;
    fp16: boolean;
    tf32: boolean;
    gradientCheckpointing: boolean;
    dataloaderNumWorkers: number;
    saveSteps: number;
    evalSteps: number;
    loggingSteps: number;
    earlyStoppingPatience?: number;
    earlyStoppingThreshold?: number;
    [key: string]: any;
  };

  @Column({ name: 'compute_config', type: 'simple-json' })
  computeConfig: {
    gpuType: string;
    gpuCount: number;
    gpuMemoryGb: number;
    cpuCount: number;
    memoryGb: number;
    storageGb: number;
    useDeepspeed: boolean;
    deepspeedConfig?: string;
    useFSDP: boolean;
    fsdpConfig?: string;
    distributedStrategy: 'ddp' | 'deepspeed' | 'fsdp' | 'accelerate';
    [key: string]: any;
  };

  @Column({ name: 'output_model_name', length: 255 })
  outputModelName: string;

  @Column({ name: 'output_model_description', type: 'text', nullable: true })
  outputModelDescription: string;

  @Column({ name: 'output_model_tags', type: 'simple-json', default: '[]' })
  outputModelTags: string[];

  @Column({ name: 'status', type: 'simple-enum', enum: FinetuningStatus, default: FinetuningStatus.PENDING })
  status: FinetuningStatus;

  @Column({ name: 'current_epoch', type: 'int', default: 0 })
  currentEpoch: number;

  @Column({ name: 'total_epochs', type: 'int', default: 0 })
  totalEpochs: number;

  @Column({ name: 'current_step', type: 'int', default: 0 })
  currentStep: number;

  @Column({ name: 'total_steps', type: 'int', default: 0 })
  totalSteps: number;

  @Column({ name: 'train_loss', type: 'decimal', precision: 10, scale: 6, nullable: true })
  trainLoss: number;

  @Column({ name: 'eval_loss', type: 'decimal', precision: 10, scale: 6, nullable: true })
  evalLoss: number;

  @Column({ name: 'metrics', type: 'simple-json', nullable: true })
  metrics: {
    perplexity?: number;
    accuracy?: number;
    f1?: number;
    bleu?: number;
    rouge?: number;
    customMetrics?: Record<string, number>;
  };

  @Column({ name: 'training_logs', type: 'simple-json', nullable: true })
  trainingLogs: Array<{
    step: number;
    epoch: number;
    loss: number;
    learningRate: number;
    gradNorm: number;
    tokensPerSecond: number;
    gpuMemoryUsed: number;
    timestamp: string;
  }>;

  @Column({ name: 'eval_results', type: 'simple-json', nullable: true })
  evalResults: Array<{
    step: number;
    metrics: Record<string, number>;
    samples: Array<{
      input: string;
      expected: string;
      generated: string;
      score: number;
    }>;
  }>;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'error_details', type: 'simple-json', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ name: 'estimated_completion_at', type: 'timestamp', nullable: true })
  estimatedCompletionAt: Date;

  @Column({ name: 'estimated_cost_usd', type: 'decimal', precision: 10, scale: 2, nullable: true })
  estimatedCostUsd: number;

  @Column({ name: 'estimated_time_minutes', type: 'int', nullable: true })
  estimatedTimeMinutes: number;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'output_model_id', type: 'uuid', nullable: true })
  outputModelId: string;

  @Column({ name: 'is_template', type: 'boolean', default: false })
  isTemplate: boolean;

  @Column({ name: 'template_id', type: 'uuid', nullable: true })
  templateId: string;

  @Column({ name: 'cost_usd', type: 'decimal', precision: 12, scale: 4, default: 0 })
  costUsd: number;

  @Column({ name: 'compute_hours', type: 'decimal', precision: 10, scale: 2, default: 0 })
  computeHours: number;
}

@Entity('finetuning_datasets')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'format'])
export class FinetuningDatasetEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'format', type: 'simple-enum', enum: DatasetFormat })
  format: DatasetFormat;

  @Column({ name: 'source_type', length: 50 })
  sourceType: string;

  @Column({ name: 'source_config', type: 'simple-json' })
  sourceConfig: {
    s3Path?: string;
    gcsPath?: string;
    azureBlobPath?: string;
    localPath?: string;
    databaseQuery?: string;
    apiEndpoint?: string;
    [key: string]: any;
  };

  @Column({ name: 'num_samples', type: 'int', default: 0 })
  numSamples: number;

  @Column({ name: 'num_train_samples', type: 'int', default: 0 })
  numTrainSamples: number;

  @Column({ name: 'num_val_samples', type: 'int', default: 0 })
  numValSamples: number;

  @Column({ name: 'num_test_samples', type: 'int', default: 0 })
  numTestSamples: number;

  @Column({ name: 'avg_tokens_per_sample', type: 'int', default: 0 })
  avgTokensPerSample: number;

  @Column({ name: 'max_tokens_per_sample', type: 'int', default: 0 })
  maxTokensPerSample: number;

  @Column({ name: 'vocab_size', type: 'int', nullable: true })
  vocabSize: number;

  @Column({ name: 'languages', type: 'simple-json', default: '[]' })
  languages: string[];

  @Column({ name: 'domains', type: 'simple-json', default: '[]' })
  domains: string[];

  @Column({ name: 'quality_score', type: 'decimal', precision: 3, scale: 2, nullable: true })
  qualityScore: number;

  @Column({ name: 'quality_metrics', type: 'simple-json', nullable: true })
  qualityMetrics: {
    diversity?: number;
    toxicity?: number;
    pii?: number;
    bias?: number;
    completeness?: number;
    consistency?: number;
  };

  @Column({ name: 'preprocessing_config', type: 'simple-json', nullable: true })
  preprocessingConfig: {
    deduplication?: boolean;
    filtering?: Record<string, any>;
    augmentation?: Record<string, any>;
    tokenization?: Record<string, any>;
  };

  @Column({ name: 'status', length: 50, default: 'pending' })
  status: string;

  @Column({ name: 'version', type: 'int', default: 1 })
  version: number;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'processed_at', type: 'timestamp', nullable: true })
  processedAt: Date;
}

@Entity('finetuning_templates')
@Index(['organizationId', 'architecture', 'method'])
export class FinetuningTemplateEntity {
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

  @Column({ name: 'architecture', type: 'simple-enum', enum: ModelArchitecture })
  architecture: ModelArchitecture;

  @Column({ name: 'method', type: 'simple-enum', enum: FinetuningMethod })
  method: FinetuningMethod;

  @Column({ name: 'method_config', type: 'simple-json' })
  methodConfig: Record<string, any>;

  @Column({ name: 'training_config', type: 'simple-json' })
  trainingConfig: Record<string, any>;

  @Column({ name: 'compute_config', type: 'simple-json' })
  computeConfig: Record<string, any>;

  @Column({ name: 'dataset_format', type: 'simple-enum', enum: DatasetFormat })
  datasetFormat: DatasetFormat;

  @Column({ name: 'dataset_config', type: 'simple-json', nullable: true })
  datasetConfig: Record<string, any>;

  @Column({ name: 'use_cases', type: 'simple-json', default: '[]' })
  useCases: string[];

  @Column({ name: 'estimated_cost_usd', type: 'decimal', precision: 10, scale: 2, nullable: true })
  estimatedCostUsd: number;

  @Column({ name: 'estimated_time_minutes', type: 'int', nullable: true })
  estimatedTimeMinutes: number;

  @Column({ name: 'is_system', type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ name: 'is_public', type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ name: 'rating', type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ name: 'usage_count', type: 'int', default: 0 })
  usageCount: number;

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

@Entity('finetuning_evaluations')
@Index(['organizationId', 'jobId'])
@Index(['organizationId', 'modelId'])
export class FinetuningEvaluationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'job_id', type: 'uuid' })
  jobId: string;

  @ManyToOne(() => FinetuningJobEntity)
  @JoinColumn({ name: 'job_id' })
  job: FinetuningJobEntity;

  @Column({ name: 'model_id', type: 'uuid', nullable: true })
  modelId: string;

  @Column({ name: 'evaluation_name', length: 255 })
  evaluationName: string;

  @Column({ name: 'evaluation_type', length: 50 })
  evaluationType: string;

  @Column({ name: 'benchmark_config', type: 'simple-json' })
  benchmarkConfig: {
    dataset: string;
    metrics: string[];
    numSamples: number;
    fewShot?: number;
    temperature?: number;
    maxTokens?: number;
  };

  @Column({ name: 'results', type: 'simple-json' })
  results: {
    overallScore: number;
    metricScores: Record<string, number>;
    perCategoryScores?: Record<string, Record<string, number>>;
    samples: Array<{
      input: string;
      expected: string;
      generated: string;
      scores: Record<string, number>;
      passed: boolean;
    }>;
    comparison?: {
      baseModelScores: Record<string, number>;
      improvement: Record<string, number>;
    };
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
}

export const FinetuningEntities = [
  FinetuningJobEntity,
  FinetuningDatasetEntity,
  FinetuningTemplateEntity,
  FinetuningEvaluationEntity,
];