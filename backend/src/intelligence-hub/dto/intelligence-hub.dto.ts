import { IsString, IsOptional, IsEnum, IsObject, IsArray, ValidateNested, IsNumber, Min, Max, IsDateString, IsUUID, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { IntelligenceModuleType, IntelligenceStatus } from '../entities/intelligence-hub.entity';

export class IntelligenceHubConfigurationDto {
  @IsOptional()
  @IsObject()
  processing?: Record<string, any>;

  @IsOptional()
  @IsObject()
  alerts?: Record<string, any>;

  @IsOptional()
  @IsObject()
  integrations?: Record<string, any>;

  @IsOptional()
  @IsObject()
  ml_models?: Record<string, any>;
}

export class CreateIntelligenceHubDto {
  @IsString()
  @IsEnum(IntelligenceModuleType)
  module_type: IntelligenceModuleType;

  @IsString()
  display_name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(IntelligenceStatus)
  status?: IntelligenceStatus;

  @IsOptional()
  @ValidateNested()
  @Type(() => IntelligenceHubConfigurationDto)
  configuration?: IntelligenceHubConfigurationDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  data_sources?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  output_channels?: string[];

  @IsOptional()
  @IsString()
  processing_schedule?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateIntelligenceHubDto {
  @IsOptional()
  @IsString()
  display_name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(IntelligenceStatus)
  status?: IntelligenceStatus;

  @IsOptional()
  @ValidateNested()
  @Type(() => IntelligenceHubConfigurationDto)
  configuration?: IntelligenceHubConfigurationDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  data_sources?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  output_channels?: string[];

  @IsOptional()
  @IsString()
  processing_schedule?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class IntelligenceHubFiltersDto {
  @IsOptional()
  @IsString()
  @IsEnum(IntelligenceModuleType)
  module_type?: IntelligenceModuleType;

  @IsOptional()
  @IsString()
  @IsEnum(IntelligenceStatus)
  status?: IntelligenceStatus;

  @IsOptional()
  @IsString()
  search?: string;
}

export class TriggerProcessingDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modules?: string[];

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  force?: boolean;
}