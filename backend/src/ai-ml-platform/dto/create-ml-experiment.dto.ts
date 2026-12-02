import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsUUID,
  IsInt,
  Min,
  Max,
  IsArray,
  ValidateNested,
  IsNumber,
  IsBoolean,
  IsUrl,
} from 'class-validator';
import { Type } from 'class-transformer';
import { MLExperimentType } from '../entities/ml-experiment.entity';

export class CreateMLExperimentDto {
  @IsOptional()
  @IsUUID()
  modelId?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(MLExperimentType)
  experimentType: MLExperimentType;

  @IsOptional()
  @IsObject()
  searchSpace?: Record<string, any>;

  @IsOptional()
  @IsObject()
  fixedParameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  optimizationMetric?: Record<string, any>;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  maxTrials?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  maxConcurrentTrials?: number;

  @IsOptional()
  @IsObject()
  algorithmConfig?: Record<string, any>;

  @IsOptional()
  @IsUrl()
  codeRepository?: string;

  @IsOptional()
  @IsString()
  codeCommitHash?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}

export class UpdateMLExperimentDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  searchSpace?: Record<string, any>;

  @IsOptional()
  @IsObject()
  optimizationMetric?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CompleteExperimentDto {
  @IsObject()
  bestTrial: Record<string, any>;

  @IsObject()
  bestMetrics: Record<string, number>;

  @IsObject()
  bestHyperparameters: Record<string, any>;

  @IsInt()
  @Min(1)
  finalTrialCount: number;
}