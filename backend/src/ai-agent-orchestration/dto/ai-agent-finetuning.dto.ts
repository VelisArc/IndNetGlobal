import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsNumber,
  IsBoolean,
  IsUUID,
  IsUrl,
  Min,
  Max,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  FinetuningStatus,
  FinetuningMethod,
  BaseModelProvider,
  DatasetType,
} from '../entities/ai-agent-finetuning.entity';

export {
  FinetuningStatus,
  FinetuningMethod,
  BaseModelProvider,
  DatasetType,
};

// ==================== CREATE DTOS ====================

export class CreateFinetuningJobDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(BaseModelProvider)
  provider: BaseModelProvider;

  @ApiProperty()
  @IsString()
  baseModel: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  baseModelVersion?: string;

  @ApiProperty({ enum: FinetuningMethod })
  @IsEnum(FinetuningMethod)
  method: FinetuningMethod;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FinetuningHyperparametersDto)
  hyperparameters?: FinetuningHyperparametersDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => FinetuningDatasetDto)
  dataset: FinetuningDatasetDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FinetuningComputeDto)
  compute?: FinetuningComputeDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FinetuningEvaluationDto)
  evaluation?: FinetuningEvaluationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FinetuningMonitoringDto)
  monitoring?: FinetuningMonitoringDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FinetuningDeploymentDto)
  deployment?: FinetuningDeploymentDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}


export class UpdateFinetuningJobDto extends PartialType(CreateFinetuningJobDto) {}

export class FinetuningHyperparametersDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.0000001)
  @Max(1)
  learningRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1024)
  batchSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  numEpochs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  warmupSteps?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  weightDecay?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  dropout?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxSeqLength?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  gradientAccumulationSteps?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['adam', 'adamw', 'sgd', 'rmsprop', 'adafactor'])
  optimizer?: 'adam' | 'adamw' | 'sgd' | 'rmsprop' | 'adafactor';

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['cosine', 'linear', 'constant', 'reduce_on_plateau', 'cosine_with_restarts'])
  scheduler?: 'cosine' | 'linear' | 'constant' | 'reduce_on_plateau' | 'cosine_with_restarts';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  loraRank?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.001)
  @Max(1)
  loraAlpha?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  loraDropout?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  targetModules?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['nf4', 'fp4'])
  quantType?: 'nf4' | 'fp4';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  doubleQuant?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['float16', 'bfloat16', 'float32'])
  computeDtype?: 'float16' | 'bfloat16' | 'float32';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customParams?: Record<string, any>;
}

export class FinetuningDatasetDto {
  @ApiProperty({ enum: DatasetType })
  @IsEnum(DatasetType)
  type: DatasetType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  datasetId?: string;

  @ApiProperty({ enum: ['upload', 'database', 'api', 'synthetic', 'huggingface', 'existing_job'] })
  @IsEnum(['upload', 'database', 'api', 'synthetic', 'huggingface', 'existing_job'])
  dataSource: 'upload' | 'database' | 'api' | 'synthetic' | 'huggingface' | 'existing_job';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  sourceUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  sourceConfig?: Record<string, any>;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  trainSplit: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  validationSplit: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  testSplit: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxSeqLength?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  packing?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  preprocessing?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  augmentation?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  format?: string;
}

export class FinetuningComputeDto {
  @ApiProperty({ enum: ['local', 'aws', 'gcp', 'azure', 'kubernetes', 'lambda', 'runpod', 'vast', 'custom'] })
  @IsEnum(['local', 'aws', 'gcp', 'azure', 'kubernetes', 'lambda', 'runpod', 'vast', 'custom'])
  provider: 'local' | 'aws' | 'gcp' | 'azure' | 'kubernetes' | 'lambda' | 'runpod' | 'vast' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instanceType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  gpuCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gpuType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  cpuCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  memoryGb?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  storageGb?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  region?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  spotInstance?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxPricePerHour?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DistributedConfigDto)
  distributedConfig?: DistributedConfigDto;
}

export class DistributedConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  strategy?: 'ddp' | 'fsdp' | 'deepspeed' | 'colossalai';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  nodeCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  masterAddr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  masterPort?: number;
}

export class FinetuningEvaluationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  metrics?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(10)
  evalSteps?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  evalDatasetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  benchmarkDatasets?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => HumanEvaluationDto)
  humanEvaluationDto?: HumanEvaluationDto;
}

export class HumanEvaluationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  evaluators?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  criteria?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instructions?: string;
}

export class FinetuningMonitoringDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['debug', 'info', 'warn', 'error'])
  loggingLevel?: 'debug' | 'info' | 'warn' | 'error';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  logInterval?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  tensorboardEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  wandbEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  mlflowEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  customMetrics?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AlertingDto)
  alertingDto?: AlertingDto;
}

export class AlertingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  onFailure?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  onMetricThreshold?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUrl({}, { each: true })
  webhookUrls?: string[];
}

export class FinetuningDeploymentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoDeploy?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetEnvironment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deploymentStrategy?: 'canary' | 'blue_green' | 'rolling' | 'recreate';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  healthCheckEndpoint?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  rollbackOnFailure?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  trafficSplit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  monitoringPeriodMinutes?: number;
}

// ==================== DATASET DTOS ====================

export class CreateDatasetDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DatasetType })
  @IsEnum(DatasetType)
  type: DatasetType;

  @ApiProperty()
  @IsEnum(['upload', 'database', 'api', 'synthetic', 'huggingface'])
  dataSource: 'upload' | 'database' | 'api' | 'synthetic' | 'huggingface';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  sourceUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  sourceConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tokenizer?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}


// ==================== EVALUATION DTOS ====================

export class CreateEvaluationDto {
  @ApiProperty()
  @IsUUID()
  jobId: string;

  @ApiProperty()
  @IsString()
  evaluationType: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  datasetName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metrics?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  perSampleResults?: Record<string, any>[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  aggregatedResults?: Record<string, any>;
}

// ==================== MODEL REGISTRY DTOS ====================

export class CreateModelRegistryDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(BaseModelProvider)
  provider: BaseModelProvider;

  @ApiProperty()
  @IsString()
  baseModel: string;

  @ApiProperty()
  @IsString()
  modelType: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  finetuningJobId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  modelConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  artifactUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  artifactChecksum?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}


// ==================== PROMPT TEMPLATE DTOS ====================

export class CreatePromptTemplateDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  template: string;

  @ApiProperty()
  @IsString()
  category: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  modelConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  examples?: Array<{ input: Record<string, any>; output: string; description?: string }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  guardrails?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}


// ==================== QUERY DTOS ====================

export class FinetuningJobQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(FinetuningStatus)
  status?: FinetuningStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(BaseModelProvider)
  provider?: BaseModelProvider;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  baseModel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional({ enum: ['ASC', 'DESC'] })
  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}

export class DatasetQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(DatasetType)
  type?: DatasetType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tag?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional({ enum: ['ASC', 'DESC'] })
  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}

export class EvaluationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  jobId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  evaluationType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

// ==================== RESPONSE DTOS ====================

export class FinetuningJobResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  status: FinetuningStatus;

  @ApiProperty()
  provider: BaseModelProvider;

  @ApiProperty()
  baseModel: string;

  @ApiPropertyOptional()
  baseModelVersion?: string;

  @ApiProperty()
  method: FinetuningMethod;

  @ApiProperty()
  organizationId: string;

  @ApiPropertyOptional()
  createdById?: string;

  @ApiProperty()
  hyperparameters: FinetuningHyperparametersDto;

  @ApiProperty()
  dataset: FinetuningDatasetDto;

  @ApiPropertyOptional()
  compute?: FinetuningComputeDto;

  @ApiPropertyOptional()
  evaluation?: FinetuningEvaluationDto;

  @ApiPropertyOptional()
  monitoring?: FinetuningMonitoringDto;

  @ApiPropertyOptional()
  deployment?: FinetuningDeploymentDto;

  @ApiProperty()
  trainingMetrics: Record<string, any>;

  @ApiProperty()
  finalMetrics: Record<string, any>;

  @ApiProperty()
  costTracking: Record<string, any>;

  @ApiProperty()
  artifacts: Record<string, any>;

  @ApiProperty()
  errorDetails: Record<string, any>;

  @ApiProperty()
  version: number;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiProperty()
  currentEpoch: number;

  @ApiProperty()
  currentStep: number;

  @ApiProperty()
  totalSteps: number;

  @ApiProperty()
  progressPercent: number;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiPropertyOptional()
  startedAt?: Date;

  @ApiPropertyOptional()
  completedAt?: Date;

  @ApiPropertyOptional()
  deployedAt?: Date;
}

export class DatasetResponseDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional()
  jobId?: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  type: DatasetType;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  stats: Record<string, any>;

  @ApiPropertyOptional()
  schema?: Record<string, any>;

  @ApiProperty()
  preprocessing: Record<string, any>;

  @ApiProperty()
  storage: Record<string, any>;

  @ApiProperty()
  qualityMetrics: Record<string, any>;

  @ApiProperty()
  version: number;

  @ApiProperty()
  isActive: boolean;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiPropertyOptional()
  createdAt?: Date;

  @ApiPropertyOptional()
  updatedAt?: Date;
}

export class EvaluationResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  jobId: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  evaluationType: string;

  @ApiPropertyOptional()
  datasetName?: string;

  @ApiProperty()
  metrics: Record<string, any>;

  @ApiPropertyOptional()
  perSampleResults?: Record<string, any>[];

  @ApiPropertyOptional()
  aggregatedResults?: Record<string, any>;

  @ApiPropertyOptional()
  comparison?: Record<string, any>;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiProperty()
  completedAt: Date;

  @ApiProperty()
  createdAt: Date;
}

export class ModelRegistryResponseDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional()
  finetuningJobId?: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  version: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  provider: BaseModelProvider;

  @ApiProperty()
  baseModel: string;

  @ApiProperty()
  modelType: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  modelConfig: Record<string, any>;

  @ApiProperty()
  artifacts: Record<string, any>;

  @ApiProperty()
  performance: Record<string, any>;

  @ApiProperty()
  deployment: Record<string, any>;

  @ApiProperty()
  governance: Record<string, any>;

  @ApiProperty()
  usage: Record<string, any>;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiPropertyOptional()
  deployedAt?: Date;

  @ApiPropertyOptional()
  archivedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class PromptTemplateResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  category: string;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  template: string;

  @ApiProperty()
  variables: any[];

  @ApiProperty()
  modelConfig: Record<string, any>;

  @ApiProperty()
  examples: Array<{ input: Record<string, any>; output: string; description?: string }>;

  @ApiProperty()
  evaluation: Record<string, any>;

  @ApiProperty()
  guardrails: Record<string, any>;

  @ApiProperty()
  version: number;

  @ApiProperty()
  isPublic: boolean;

  @ApiProperty()
  usageCount: number;

  @ApiProperty()
  rating: number;

  @ApiProperty()
  reviewCount: number;

  @ApiProperty()
  isActive: boolean;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

// ==================== PAGINATED RESPONSE DTO ====================

export class PaginatedResponseDto<T> {
  @ApiProperty({ isArray: true })
  data: T[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}
