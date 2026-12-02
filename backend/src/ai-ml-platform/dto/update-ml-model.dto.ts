import { IsString, IsOptional, IsEnum, IsObject, IsBoolean, IsArray } from 'class-validator';
import { MLModelStatus, MLModelType, MLFramework } from '../entities/ml-model.entity';

export class UpdateMLModelDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(MLModelType)
  modelType?: MLModelType;

  @IsOptional()
  @IsEnum(MLFramework)
  framework?: MLFramework;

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
  @IsEnum(MLModelStatus)
  status?: MLModelStatus;

  @IsOptional()
  @IsObject()
  trainingMetrics?: Record<string, any>;

  @IsOptional()
  @IsObject()
  validationMetrics?: Record<string, any>;

  @IsOptional()
  @IsObject()
  testMetrics?: Record<string, any>;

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

  @IsOptional()
  @IsString()
  modelPath?: string;

  @IsOptional()
  @IsObject()
  deploymentConfig?: Record<string, any>;
}