import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  IsArray,
  IsInt,
  Min,
  Max,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ExplainabilityMethod, ExplainabilityScope } from '../entities/explainability-report.entity';

export class ExplainabilityRequestDto {
  @IsUUID()
  modelId: string;

  @IsEnum(ExplainabilityMethod)
  method: ExplainabilityMethod;

  @IsEnum(ExplainabilityScope)
  @IsOptional()
  scope?: ExplainabilityScope;

  @IsObject()
  @IsOptional()
  inputData?: Record<string, any>;

  @IsArray()
  @IsOptional()
  inputDataSample?: Record<string, any>[];

  @IsInt()
  @Min(10)
  @Max(10000)
  @IsOptional()
  sampleSize?: number;

  @IsObject()
  @IsOptional()
  methodConfig?: Record<string, any>;

  @IsObject()
  @IsOptional()
  visualizationConfig?: Record<string, any>;
}

export class BatchExplainabilityRequestDto {
  @IsUUID()
  modelId: string;

  @IsArray()
  @IsEnum(ExplainabilityMethod, { each: true })
  methods: ExplainabilityMethod[];

  @IsEnum(ExplainabilityScope)
  @IsOptional()
  scope?: ExplainabilityScope;

  @IsObject()
  @IsOptional()
  inputData?: Record<string, any>;

  @IsArray()
  @IsOptional()
  inputDataSample?: Record<string, any>[];

  @IsInt()
  @Min(10)
  @Max(10000)
  @IsOptional()
  sampleSize?: number;

  @IsObject()
  @IsOptional()
  methodConfigs?: Record<string, Record<string, any>>;
}

export class ExplainabilityComparisonDto {
  @IsArray()
  @IsUUID('4', { each: true })
  modelIds: string[];

  @IsEnum(ExplainabilityMethod)
  method: ExplainabilityMethod;

  @IsObject()
  @IsOptional()
  inputData?: Record<string, any>;

  @IsArray()
  @IsOptional()
  inputDataSample?: Record<string, any>[];
}

export class FeatureInteractionRequestDto {
  @IsUUID()
  modelId: string;

  @IsArray()
  @IsString({ each: true })
  features: string[];

  @IsObject()
  @IsOptional()
  inputData?: Record<string, any>;

  @IsInt()
  @Min(10)
  @Max(10000)
  @IsOptional()
  sampleSize?: number;
}

export class CounterfactualRequestDto {
  @IsUUID()
  modelId: string;

  @IsObject()
  instance: Record<string, any>;

  @IsString()
  targetOutcome: string;

  @IsObject()
  @IsOptional()
  constraints?: Record<string, any>;

  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  maxCounterfactuals?: number;
}

export class WhatIfAnalysisDto {
  @IsUUID()
  modelId: string;

  @IsObject()
  baseInstance: Record<string, any>;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FeaturePerturbationDto)
  perturbations: FeaturePerturbationDto[];
}

export class FeaturePerturbationDto {
  @IsString()
  feature: string;

  @IsArray()
  values: any[];

  @IsString()
  @IsOptional()
  perturbationType?: 'absolute' | 'relative' | 'categorical';
}