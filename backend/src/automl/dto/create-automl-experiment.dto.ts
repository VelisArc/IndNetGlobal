import {
  IsString,
  IsOptional,
  IsEnum,
  IsInt,
  Min,
  Max,
  IsObject,
  ValidateNested,
  IsUUID,
  IsBoolean,
  IsArray,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AutoMLTaskType, AutoMLFramework, AutoMLMetric } from '../entities/automl-experiment.entity';

export class SearchSpaceConfigDto {
  @IsObject()
  @IsOptional()
  algorithms?: Record<string, any>;

  @IsObject()
  @IsOptional()
  hyperparameters?: Record<string, any>;

  @IsObject()
  @IsOptional()
  featureEngineering?: Record<string, any>;
}

export class FeatureEngineeringConfigDto {
  @IsBoolean()
  @IsOptional()
  autoFeatureSelection?: boolean;

  @IsBoolean()
  @IsOptional()
  autoEncoding?: boolean;

  @IsBoolean()
  @IsOptional()
  autoScaling?: boolean;

  @IsBoolean()
  @IsOptional()
  autoImputation?: boolean;

  @IsBoolean()
  @IsOptional()
  autoDimensionalityReduction?: boolean;

  @IsObject()
  @IsOptional()
  customTransformers?: Record<string, any>;

  @IsInt()
  @Min(1)
  @Max(1000)
  @IsOptional()
  maxFeatures?: number;
}

export class ModelSelectionConfigDto {
  @IsBoolean()
  @IsOptional()
  includeEnsembles?: boolean;

  @IsBoolean()
  @IsOptional()
  includeDeepLearning?: boolean;

  @IsBoolean()
  @IsOptional()
  includeLinearModels?: boolean;

  @IsBoolean()
  @IsOptional()
  includeTreeModels?: boolean;

  @IsArray()
  @IsOptional()
  excludedAlgorithms?: string[];

  @IsArray()
  @IsOptional()
  includedAlgorithms?: string[];

  @IsObject()
  @IsOptional()
  ensembleConfig?: Record<string, any>;
}

export class HyperparameterConfigDto {
  @IsObject()
  @IsOptional()
  sampler?: Record<string, any>;

  @IsObject()
  @IsOptional()
  pruner?: Record<string, any>;

  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  nStartupTrials?: number;

  @IsInt()
  @Min(1)
  @Max(1000)
  @IsOptional()
  nWarmupSteps?: number;
}

export class ResourceConstraintsDto {
  @IsInt()
  @Min(1)
  @Max(128)
  @IsOptional()
  maxCpuCores?: number;

  @IsInt()
  @Min(1)
  @Max(512)
  @IsOptional()
  maxMemoryGb?: number;

  @IsInt()
  @Min(0)
  @Max(8)
  @IsOptional()
  maxGpuCount?: number;

  @IsInt()
  @Min(1)
  @Max(1000)
  @IsOptional()
  maxDiskGb?: number;

  @IsInt()
  @Min(60)
  @Max(604800)
  @IsOptional()
  maxRuntimeSeconds?: number;
}

export class DatasetConfigDto {
  @IsUUID()
  @IsOptional()
  datasetId?: string;

  @IsString()
  @IsOptional()
  targetColumn?: string;

  @IsArray()
  @IsOptional()
  featureColumns?: string[];

  @IsArray()
  @IsOptional()
  ignoreColumns?: string[];

  @IsObject()
  @IsOptional()
  columnTypes?: Record<string, string>;

  @IsObject()
  @IsOptional()
  preprocessing?: Record<string, any>;
}

export class TrainTestSplitDto {
  @IsInt()
  @Min(10)
  @Max(90)
  @IsOptional()
  testSize?: number;

  @IsInt()
  @Min(10)
  @Max(90)
  @IsOptional()
  validationSize?: number;

  @IsBoolean()
  @IsOptional()
  stratify?: boolean;

  @IsInt()
  @IsOptional()
  randomState?: number;

  @IsBoolean()
  @IsOptional()
  shuffle?: boolean;

  @IsString()
  @IsOptional()
  timeColumn?: string;
}

export class CrossValidationConfigDto {
  @IsInt()
  @Min(2)
  @Max(20)
  @IsOptional()
  nFolds?: number;

  @IsBoolean()
  @IsOptional()
  stratified?: boolean;

  @IsBoolean()
  @IsOptional()
  shuffle?: boolean;

  @IsInt()
  @IsOptional()
  randomState?: number;

  @IsString()
  @IsOptional()
  timeSeriesSplit?: string;
}

export class CreateAutoMLExperimentDto {
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(AutoMLTaskType)
  taskType: AutoMLTaskType;

  @IsEnum(AutoMLFramework)
  @IsOptional()
  framework?: AutoMLFramework;

  @IsEnum(AutoMLMetric)
  optimizationMetric: AutoMLMetric;

  @IsString()
  @IsOptional()
  optimizationDirection?: 'maximize' | 'minimize';

  @IsInt()
  @Min(1)
  @Max(10000)
  @IsOptional()
  maxTrials?: number;

  @IsInt()
  @Min(60)
  @Max(604800)
  @IsOptional()
  maxRuntimeSeconds?: number;

  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  maxConcurrentTrials?: number;

  @ValidateNested()
  @Type(() => SearchSpaceConfigDto)
  @IsOptional()
  searchSpace?: SearchSpaceConfigDto;

  @ValidateNested()
  @Type(() => FeatureEngineeringConfigDto)
  @IsOptional()
  featureEngineeringConfig?: FeatureEngineeringConfigDto;

  @ValidateNested()
  @Type(() => ModelSelectionConfigDto)
  @IsOptional()
  modelSelectionConfig?: ModelSelectionConfigDto;

  @ValidateNested()
  @Type(() => HyperparameterConfigDto)
  @IsOptional()
  hyperparameterConfig?: HyperparameterConfigDto;

  @ValidateNested()
  @Type(() => ResourceConstraintsDto)
  @IsOptional()
  resourceConstraints?: ResourceConstraintsDto;

  @ValidateNested()
  @Type(() => DatasetConfigDto)
  @IsOptional()
  datasetConfig?: DatasetConfigDto;

  @ValidateNested()
  @Type(() => TrainTestSplitDto)
  @IsOptional()
  trainTestSplit?: TrainTestSplitDto;

  @ValidateNested()
  @Type(() => CrossValidationConfigDto)
  @IsOptional()
  crossValidationConfig?: CrossValidationConfigDto;
}