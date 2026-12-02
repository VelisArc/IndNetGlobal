import { IsString, IsOptional, IsObject, IsArray, IsUUID, IsBoolean, IsEnum } from 'class-validator';
import { MLPipelineType } from '../entities/ml-pipeline.entity';

export class CreateMLPipelineDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(MLPipelineType)
  pipelineType: MLPipelineType;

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