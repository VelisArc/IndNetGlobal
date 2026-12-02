import { IsOptional, IsEnum, IsObject, IsString, IsArray, IsUUID } from 'class-validator';
import { FeatureType, FeatureSourceType } from '../entities/ml-feature-store.entity';

export class CreateMLFeatureDto {
  @IsOptional()
  @IsUUID()
  featureGroupId?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(FeatureType)
  featureType: FeatureType;

  @IsEnum(FeatureSourceType)
  sourceType: FeatureSourceType;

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