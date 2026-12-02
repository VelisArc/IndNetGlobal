import { IsString, IsOptional, IsEnum, IsObject, IsUUID, IsInt, Min, Max, ValidateNested, IsArray, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { MLModelType, MLFramework } from '../entities/ml-model.entity';

export class CreateMLModelDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(MLModelType)
  modelType: MLModelType;

  @IsEnum(MLFramework)
  framework: MLFramework;

  @IsOptional()
  @IsObject()
  hyperparameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  trainingConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  modelMetadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  inputSchema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  outputSchema?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  labels?: Record<string, string>;
}

export class UpdateMLModelDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  hyperparameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  trainingConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  modelMetadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  inputSchema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  outputSchema?: Record<string, any>;

  @IsOptional()
  @IsEnum(['draft', 'training', 'trained', 'deployed', 'archived', 'failed'])
  status?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  labels?: Record<string, string>;
}

export class CreateMLModelVersionDto {
  @IsOptional()
  @IsObject()
  hyperparameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  trainingConfig?: Record<string, any>;

  @IsOptional()
  @IsString()
  codeRepository?: string;

  @IsOptional()
  @IsString()
  codeCommitHash?: string;

  @IsOptional()
  @IsString()
  dockerImage?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateMLExperimentDto {
  @IsOptional()
  @IsUUID()
  modelId?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(['hyperparameter_tuning', 'architecture_search', 'feature_engineering', 'data_augmentation', 'ensemble', 'a_b_test', 'champion_challenger', 'custom'])
  experimentType: string;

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
  @IsString()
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
}

export class CreateMLPipelineDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(['training', 'inference', 'data_processing', 'feature_engineering', 'model_evaluation', 'model_deployment', 'data_validation', 'drift_detection', 'a_b_test', 'custom'])
  pipelineType: string;

  @IsOptional()
  @IsObject()
  dagDefinition?: Record<string, any>;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  defaultParameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  parameterSchema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  resources?: Record<string, any>;

  @IsOptional()
  @IsObject()
  schedulingConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  notificationConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  retryConfig?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  modelId?: string;

  @IsOptional()
  @IsBoolean()
  isTemplate?: boolean;

  @IsOptional()
  @IsUUID()
  templateId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateMLFeatureGroupDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  entityType: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  entityKeys?: string[];

  @IsOptional()
  @IsObject()
  offlineStoreConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  onlineStoreConfig?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateMLFeatureDto {
  @IsOptional()
  @IsUUID()
  featureGroupId?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(['numerical', 'categorical', 'text', 'image', 'timestamp', 'boolean', 'embedding', 'array', 'struct'])
  featureType: string;

  @IsEnum(['raw', 'derived', 'aggregated', 'embedding', 'external', 'computed'])
  sourceType: string;

  @IsString()
  entityType: string;

  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  transformationLogic?: Record<string, any>;

  @IsOptional()
  @IsString()
  sqlDefinition?: string;

  @IsOptional()
  @IsObject()
  pythonDefinition?: Record<string, any>;

  @IsOptional()
  @IsObject()
  validationRules?: Record<string, any>;

  @IsOptional()
  @IsObject()
  driftDetectionConfig?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class MLPipelineRunDto {
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsString()
  triggerType?: string;
}

export class GetFeatureValuesDto {
  @IsArray()
  @IsString({ each: true })
  entityIds: string[];

  @IsOptional()
  @Type(() => Date)
  eventTimestamp?: Date;
}

// ==================== Feature Service DTOs ====================

export class UpsertFeatureValuesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpsertFeatureValueItemDto)
  values: UpsertFeatureValueItemDto[];
}

export class UpsertFeatureValueItemDto {
  @IsString()
  entityId: string;

  @IsOptional()
  @Type(() => Date)
  timestamp?: Date;

  @IsObject()
  value: Record<string, any>;
}

export class CreateEndpointDto {
  @IsUUID()
  featureGroupId: string;

  @IsString()
  endpointUrl: string;

  @IsOptional()
  @IsBoolean()
  isHealthy?: boolean;
}

export class ValidatePipelineDto {
  @IsObject()
  validationResults: { valid: boolean; errors: string[]; warnings: string[] };
}

export class InstantiateTemplateDto {
  @IsObject()
  params: Record<string, any>;

  @IsOptional()
  @IsString()
  nameOverride?: string;
}