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
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ExplanationMethod,
  ExplanationScope,
  ExplanationStatus,
  BiasMetric,
  DriftType,
} from '../entities/explainability.entity';

export class ExplanationMethodConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100000)
  numSamples?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  perturbationConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  baseline?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  aggregationMethod?: 'mean' | 'median' | 'max' | 'min';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  kernelWidth?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  regularization?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxInteractions?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  featureNames?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  classNames?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customParams?: Record<string, any>;
}

export class InputDataConfigDto {
  @ApiProperty()
  @IsString()
  sourceType: 'dataset' | 'inference_logs' | 'synthetic' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sourceId?: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(1000000)
  numSamples: number;

  @ApiProperty()
  @IsString()
  samplingStrategy: 'random' | 'stratified' | 'importance' | 'adversarial';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  preprocessing?: Record<string, any>;
}

export class OutputConfigDto {
  @ApiProperty()
  @IsString()
  format: 'json' | 'csv' | 'parquet' | 'html' | 'plotly';

  @ApiProperty()
  @IsBoolean()
  includeVisualizations: boolean;

  @ApiProperty()
  @IsBoolean()
  includeRawValues: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  topKFeatures?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  threshold?: number;
}

export class CreateExplanationDto {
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
  modelId: string;

  @ApiProperty()
  @IsEnum(ExplanationMethod)
  method: ExplanationMethod;

  @ApiProperty()
  @IsEnum(ExplanationScope)
  scope: ExplanationScope;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ExplanationMethodConfigDto)
  methodConfig: ExplanationMethodConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => InputDataConfigDto)
  inputDataConfig: InputDataConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => OutputConfigDto)
  outputConfig?: OutputConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isScheduled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduleCron?: string;
}

export class ExplanationListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  modelId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(ExplanationMethod)
  method?: ExplanationMethod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(ExplanationScope)
  scope?: ExplanationScope;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(ExplanationStatus)
  status?: ExplanationStatus;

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

export class ProtectedAttributeDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  type: 'categorical' | 'continuous';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  values?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  privilegedGroups?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  unprivilegedGroups?: string[];
}

export class BiasMetricConfigDto {
  @ApiProperty()
  @IsEnum(BiasMetric)
  name: BiasMetric;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  threshold: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  details?: Record<string, any>;
}

export class CreateBiasAssessmentDto {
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
  modelId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  explanationId?: string;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => ProtectedAttributeDto)
  @ArrayMinSize(1)
  protectedAttributes: ProtectedAttributeDto[];

  @ApiProperty()
  @IsString()
  targetVariable: string;

  @ApiProperty()
  @IsObject()
  favorableOutcome: any;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => BiasMetricConfigDto)
  @ArrayMinSize(1)
  metrics: BiasMetricConfigDto[];

  @ApiProperty()
  @IsObject()
  datasetConfig: {
    sourceType: 'training' | 'test' | 'production' | 'custom';
    sourceId?: string;
    numSamples: number;
    samplingStrategy: string;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  mitigationConfig?: {
    method: 'preprocessing' | 'inprocessing' | 'postprocessing' | 'adversarial';
    technique: string;
    params: Record<string, any>;
    targetMetrics: BiasMetric[];
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isScheduled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduleCron?: string;
}

export class BiasAssessmentListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  modelId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  protectedAttribute?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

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

export class DriftDetectionConfigDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;

  @ApiProperty()
  @IsEnum(DriftType)
  driftType: DriftType;

  @ApiProperty()
  @IsString()
  detectionMethod: string;

  @ApiProperty()
  @IsObject()
  referenceWindow: {
    startDate: Date;
    endDate: Date;
    numSamples: number;
    statistics: Record<string, any>;
  };

  @ApiProperty()
  @IsObject()
  currentWindow: {
    startDate: Date;
    endDate: Date;
    numSamples: number;
    statistics: Record<string, any>;
  };

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  threshold: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoAcknowledge?: boolean;
}

export class CounterfactualConfigDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  explanationId?: string;

  @ApiProperty()
  @IsString()
  instanceId: string;

  @ApiProperty()
  @IsObject()
  originalInput: Record<string, any>;

  @ApiProperty()
  @IsObject()
  originalPrediction: any;

  @ApiProperty()
  @IsObject()
  targetPrediction: any;

  @ApiProperty()
  @IsObject()
  methodConfig: {
    algorithm: 'dice' | 'wachter' | 'face' | 'c-chvae' | 'custom';
    numCounterfactuals: number;
    maxIterations: number;
    tolerance: number;
    featureWeights?: Record<string, number>;
    immutableFeatures?: string[];
    categoricalFeatures?: string[];
  };
}

export class ExplanationResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  modelId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  method: ExplanationMethod;

  @ApiProperty()
  scope: ExplanationScope;

  @ApiProperty()
  methodConfig: Record<string, any>;

  @ApiProperty()
  inputDataConfig: Record<string, any>;

  @ApiProperty()
  outputConfig: Record<string, any>;

  @ApiProperty()
  status: ExplanationStatus;

  @ApiProperty()
  progress: number;

  @ApiProperty()
  results: Record<string, any>;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiProperty()
  errorMessage: string;

  @ApiProperty()
  startedAt: Date;

  @ApiProperty()
  completedAt: Date;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  isScheduled: boolean;

  @ApiProperty()
  scheduleCron: string;

  @ApiProperty()
  lastRunAt: Date;

  @ApiProperty()
  nextRunAt: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class BiasAssessmentResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  modelId: string;

  @ApiProperty()
  explanationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  protectedAttributes: Array<any>;

  @ApiProperty()
  targetVariable: string;

  @ApiProperty()
  favorableOutcome: any;

  @ApiProperty()
  metrics: Array<any>;

  @ApiProperty()
  overallScore: number;

  @ApiProperty()
  overallPassed: boolean;

  @ApiProperty()
  datasetConfig: Record<string, any>;

  @ApiProperty()
  mitigationConfig: Record<string, any>;

  @ApiProperty()
  mitigationResults: Record<string, any>;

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
  isScheduled: boolean;

  @ApiProperty()
  scheduleCron: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class DriftDetectionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  modelId: string;

  @ApiProperty()
  driftType: DriftType;

  @ApiProperty()
  detectionMethod: string;

  @ApiProperty()
  referenceWindow: Record<string, any>;

  @ApiProperty()
  currentWindow: Record<string, any>;

  @ApiProperty()
  driftScore: number;

  @ApiProperty()
  threshold: number;

  @ApiProperty()
  driftDetected: boolean;

  @ApiProperty()
  severity: string;

  @ApiProperty()
  affectedFeatures: Array<any>;

  @ApiProperty()
  details: Record<string, any>;

  @ApiProperty()
  status: string;

  @ApiProperty()
  acknowledgedAt: Date;

  @ApiProperty()
  acknowledgedBy: string;

  @ApiProperty()
  resolvedAt: Date;

  @ApiProperty()
  resolutionAction: string;

  @ApiProperty()
  detectedAt: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class CounterfactualResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  modelId: string;

  @ApiProperty()
  explanationId: string;

  @ApiProperty()
  instanceId: string;

  @ApiProperty()
  originalInput: Record<string, any>;

  @ApiProperty()
  originalPrediction: any;

  @ApiProperty()
  targetPrediction: any;

  @ApiProperty()
  counterfactuals: Array<any>;

  @ApiProperty()
  methodConfig: Record<string, any>;

  @ApiProperty()
  bestCounterfactual: Record<string, any>;

  @ApiProperty()
  status: string;

  @ApiProperty()
  errorMessage: string;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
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
  modelType: string;

  @ApiProperty()
  taskType: string;

  @ApiProperty()
  methods: Array<any>;

  @ApiProperty()
  defaultScope: ExplanationScope;

  @ApiProperty()
  outputConfig: Record<string, any>;

  @ApiProperty()
  useCases: string[];

  @ApiProperty()
  isSystem: boolean;

  @ApiProperty()
  isPublic: boolean;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class AcknowledgeDriftDto {
  @ApiProperty()
  @IsString()
  resolutionAction: string;
}