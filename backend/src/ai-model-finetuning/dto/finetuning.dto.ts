import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsObject,
  IsArray,
  ValidateNested,
  Min,
  Max,
  IsUUID,
  Length,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  FinetuningStatus,
  FinetuningMethod,
  ModelArchitecture,
  DatasetFormat,
} from '../entities/finetuning-job.entity';

export class MethodConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  rank?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  alpha?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  dropout?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  targetModules?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  numVirtualTokens?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  adapterSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  scaling?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  initMethod?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customParams?: Record<string, any>;
}

export class DatasetConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  trainSplit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  valSplit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  testSplit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(128)
  @Max(131072)
  maxSeqLength?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  packing?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  template?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  systemPrompt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customParams?: Record<string, any>;
}

export class TrainingConfigDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(1000)
  numEpochs: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  batchSize: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  gradientAccumulationSteps: number;

  @ApiProperty()
  @IsNumber()
  @Min(1e-6)
  @Max(1)
  learningRate: number;

  @ApiProperty()
  @IsString()
  lrScheduler: 'constant' | 'linear' | 'cosine' | 'cosine_with_restarts' | 'polynomial';

  @ApiProperty()
  @IsNumber()
  @Min(0)
  warmupSteps: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  warmupRatio: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  weightDecay: number;

  @ApiProperty()
  @IsNumber()
  @Min(0.1)
  @Max(10)
  maxGradNorm: number;

  @ApiProperty()
  @IsString()
  optimizer: 'adamw' | 'adamw_8bit' | 'adamw_bnb' | 'sgd' | 'adafactor';

  @ApiProperty()
  @IsBoolean()
  bf16: boolean;

  @ApiProperty()
  @IsBoolean()
  fp16: boolean;

  @ApiProperty()
  @IsBoolean()
  tf32: boolean;

  @ApiProperty()
  @IsBoolean()
  gradientCheckpointing: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(64)
  dataloaderNumWorkers: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  saveSteps: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  evalSteps: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  loggingSteps: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  earlyStoppingPatience?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  earlyStoppingThreshold?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customParams?: Record<string, any>;
}

export class ComputeConfigDto {
  @ApiProperty()
  @IsString()
  gpuType: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(1024)
  gpuCount: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  gpuMemoryGb: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  cpuCount: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  memoryGb: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  storageGb: number;

  @ApiProperty()
  @IsBoolean()
  useDeepspeed: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deepspeedConfig?: string;

  @ApiProperty()
  @IsBoolean()
  useFSDP: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fsdpConfig?: string;

  @ApiProperty()
  @IsString()
  distributedStrategy: 'ddp' | 'deepspeed' | 'fsdp' | 'accelerate';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customParams?: Record<string, any>;
}

export class CreateFinetuningJobDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsUUID()
  baseModelId: string;

  @ApiProperty()
  @IsEnum(ModelArchitecture)
  architecture: ModelArchitecture;

  @ApiProperty()
  @IsEnum(FinetuningMethod)
  method: FinetuningMethod;

  @ApiProperty()
  @ValidateNested()
  @Type(() => MethodConfigDto)
  methodConfig: MethodConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string;

  @ApiProperty()
  @IsString()
  @Length(1, 255)
  datasetName: string;

  @ApiProperty()
  @IsEnum(DatasetFormat)
  datasetFormat: DatasetFormat;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DatasetConfigDto)
  datasetConfig?: DatasetConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => TrainingConfigDto)
  trainingConfig: TrainingConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ComputeConfigDto)
  computeConfig: ComputeConfigDto;

  @ApiProperty()
  @IsString()
  @Length(1, 255)
  outputModelName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  outputModelDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  outputModelTags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isTemplate?: boolean;
}

export class UpdateFinetuningJobDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TrainingConfigDto)
  trainingConfig?: TrainingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ComputeConfigDto)
  computeConfig?: ComputeConfigDto;
}

export class CreateDatasetDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(DatasetFormat)
  format: DatasetFormat;

  @ApiProperty()
  @IsString()
  @Length(1, 100)
  sourceType: string;

  @ApiProperty()
  @IsObject()
  sourceConfig: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DatasetConfigDto)
  preprocessingConfig?: DatasetConfigDto;
}

export class CreateTemplateDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(ModelArchitecture)
  architecture: ModelArchitecture;

  @ApiProperty()
  @IsEnum(FinetuningMethod)
  method: FinetuningMethod;

  @ApiProperty()
  @IsObject()
  methodConfig: Record<string, any>;

  @ApiProperty()
  @IsObject()
  trainingConfig: Record<string, any>;

  @ApiProperty()
  @IsObject()
  computeConfig: Record<string, any>;

  @ApiProperty()
  @IsEnum(DatasetFormat)
  datasetFormat: DatasetFormat;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  datasetConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  useCases?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedCostUsd?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedTimeMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class FinetuningJobResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  baseModelId: string;

  @ApiProperty()
  baseModelName: string;

  @ApiProperty()
  architecture: ModelArchitecture;

  @ApiProperty()
  method: FinetuningMethod;

  @ApiProperty()
  methodConfig: Record<string, any>;

  @ApiProperty()
  datasetId: string;

  @ApiProperty()
  datasetName: string;

  @ApiProperty()
  datasetFormat: DatasetFormat;

  @ApiProperty()
  datasetConfig: Record<string, any>;

  @ApiProperty()
  trainingConfig: Record<string, any>;

  @ApiProperty()
  computeConfig: Record<string, any>;

  @ApiProperty()
  outputModelName: string;

  @ApiProperty()
  outputModelDescription: string;

  @ApiProperty()
  outputModelTags: string[];

  @ApiProperty()
  status: FinetuningStatus;

  @ApiProperty()
  currentEpoch: number;

  @ApiProperty()
  totalEpochs: number;

  @ApiProperty()
  currentStep: number;

  @ApiProperty()
  totalSteps: number;

  @ApiProperty()
  trainLoss: number;

  @ApiProperty()
  evalLoss: number;

  @ApiProperty()
  metrics: Record<string, any>;

  @ApiProperty()
  trainingLogs: Array<any>;

  @ApiProperty()
  evalResults: Array<any>;

  @ApiProperty()
  errorMessage: string;

  @ApiProperty()
  errorDetails: Record<string, any>;

  @ApiProperty()
  startedAt: Date;

  @ApiProperty()
  completedAt: Date;

  @ApiProperty()
  estimatedCompletionAt: Date;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  outputModelId: string;

  @ApiProperty()
  isTemplate: boolean;

  @ApiProperty()
  templateId: string;

  @ApiProperty()
  costUsd: number;

  @ApiProperty()
  computeHours: number;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class FinetuningJobListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(FinetuningStatus)
  status?: FinetuningStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  baseModelId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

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
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class DatasetResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  format: DatasetFormat;

  @ApiProperty()
  sourceType: string;

  @ApiProperty()
  sourceConfig: Record<string, any>;

  @ApiProperty()
  numSamples: number;

  @ApiProperty()
  numTrainSamples: number;

  @ApiProperty()
  numValSamples: number;

  @ApiProperty()
  numTestSamples: number;

  @ApiProperty()
  avgTokensPerSample: number;

  @ApiProperty()
  maxTokensPerSample: number;

  @ApiProperty()
  vocabSize: number;

  @ApiProperty()
  languages: string[];

  @ApiProperty()
  domains: string[];

  @ApiProperty()
  qualityScore: number;

  @ApiProperty()
  qualityMetrics: Record<string, any>;

  @ApiProperty()
  status: string;

  @ApiProperty()
  version: number;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty()
  processedAt: Date;
}

export class TemplateResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  architecture: ModelArchitecture;

  @ApiProperty()
  method: FinetuningMethod;

  @ApiProperty()
  methodConfig: Record<string, any>;

  @ApiProperty()
  trainingConfig: Record<string, any>;

  @ApiProperty()
  computeConfig: Record<string, any>;

  @ApiProperty()
  datasetFormat: DatasetFormat;

  @ApiProperty()
  datasetConfig: Record<string, any>;

  @ApiProperty()
  useCases: string[];

  @ApiProperty()
  estimatedCostUsd: number;

  @ApiProperty()
  estimatedTimeMinutes: number;

  @ApiProperty()
  isSystem: boolean;

  @ApiProperty()
  isPublic: boolean;

  @ApiProperty()
  rating: number;

  @ApiProperty()
  usageCount: number;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class StartEvaluationDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  evaluationName: string;

  @ApiProperty()
  @IsString()
  @Length(1, 100)
  evaluationType: string;

  @ApiProperty()
  @IsObject()
  benchmarkConfig: {
    dataset: string;
    metrics: string[];
    numSamples: number;
    fewShot?: number;
    temperature?: number;
    maxTokens?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  modelId?: string;
}

export class EvaluationResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  jobId: string;

  @ApiProperty()
  modelId: string;

  @ApiProperty()
  evaluationName: string;

  @ApiProperty()
  evaluationType: string;

  @ApiProperty()
  benchmarkConfig: Record<string, any>;

  @ApiProperty()
  results: Record<string, any>;

  @ApiProperty()
  status: string;

  @ApiProperty()
  errorMessage: string;

  @ApiProperty()
  startedAt: Date;

  @ApiProperty()
  completedAt: Date;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;
}