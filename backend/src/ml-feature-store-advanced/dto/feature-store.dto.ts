import { IsString, IsOptional, IsEnum, IsUUID, IsObject, ValidateNested, IsArray, IsNumber, Min, Max, IsBoolean, IsUrl, IsDate } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  FeatureStoreType,
  FeatureStoreStatus,
  FeatureDataType,
  FeatureStatus,
  FeatureSourceType,
  FeatureSetType,
  FeatureSetStatus,
  FeatureViewType,
  FeatureViewStatus,
  TransformationType,
  TransformationStatus,
} from '../entities';

export class FeatureStoreConfigurationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  onlineStore?: {
    type: 'redis' | 'dynamodb' | 'cassandra' | 'custom';
    connectionString?: string;
    ttlSeconds?: number;
    maxConnections?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  offlineStore?: {
    type: 'postgresql' | 'bigquery' | 'snowflake' | 'delta_lake' | 'iceberg' | 'hudi';
    connectionString?: string;
    tablePrefix?: string;
    partitioningStrategy?: 'time' | 'entity' | 'hybrid';
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  serving?: {
    enabled: boolean;
    endpoint?: string;
    authType?: 'none' | 'api_key' | 'oauth' | 'mtls';
    rateLimitRps?: number;
    cacheTtlSeconds?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  monitoring?: {
    enabled: boolean;
    metricsIntervalSeconds?: number;
    alertThresholds?: {
      latencyP99Ms?: number;
      errorRatePercent?: number;
      stalenessHours?: number;
    };
  };
}

export class FeatureStoreMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owner?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  costCenter?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceLabels?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  documentationUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  lineageTracking?: boolean;
}

export class CreateFeatureStoreDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: FeatureStoreType })
  @IsEnum(FeatureStoreType)
  type: FeatureStoreType;

  @ApiProperty()
  @IsString()
  projectId: string;

  @ApiProperty()
  @IsString()
  environment: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FeatureStoreConfigurationDto)
  configuration?: FeatureStoreConfigurationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FeatureStoreMetadataDto)
  metadata?: FeatureStoreMetadataDto;
}

export class UpdateFeatureStoreDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: FeatureStoreType })
  @IsOptional()
  @IsEnum(FeatureStoreType)
  type?: FeatureStoreType;

  @ApiPropertyOptional({ enum: FeatureStoreStatus })
  @IsOptional()
  @IsEnum(FeatureStoreStatus)
  status?: FeatureStoreStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FeatureStoreConfigurationDto)
  configuration?: FeatureStoreConfigurationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FeatureStoreMetadataDto)
  metadata?: FeatureStoreMetadataDto;
}

export class FeatureStoreQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  projectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  environment?: string;

  @ApiPropertyOptional({ enum: FeatureStoreType })
  @IsOptional()
  @IsEnum(FeatureStoreType)
  type?: FeatureStoreType;

  @ApiPropertyOptional({ enum: FeatureStoreStatus })
  @IsOptional()
  @IsEnum(FeatureStoreStatus)
  status?: FeatureStoreStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number = 0;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class FeatureDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  entityType: string;

  @ApiProperty({ enum: FeatureDataType })
  @IsEnum(FeatureDataType)
  dataType: FeatureDataType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  dimension?: number;

  @ApiProperty({ enum: FeatureStatus })
  @IsEnum(FeatureStatus)
  status: FeatureStatus;

  @ApiProperty({ enum: FeatureSourceType })
  @IsEnum(FeatureSourceType)
  sourceType: FeatureSourceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  sourceConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  validationRules?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  servingConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateFeatureDto extends FeatureDto {
  @ApiProperty()
  @IsUUID()
  featureStoreId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  featureSetId?: string;
}

export class UpdateFeatureDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: FeatureDataType })
  @IsOptional()
  @IsEnum(FeatureDataType)
  dataType?: FeatureDataType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  dimension?: number;

  @ApiPropertyOptional({ enum: FeatureStatus })
  @IsOptional()
  @IsEnum(FeatureStatus)
  status?: FeatureStatus;

  @ApiPropertyOptional({ enum: FeatureSourceType })
  @IsOptional()
  @IsEnum(FeatureSourceType)
  sourceType?: FeatureSourceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  sourceConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  validationRules?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  servingConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class FeatureSetDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  entityType: string;

  @ApiProperty({ enum: FeatureSetType })
  @IsEnum(FeatureSetType)
  type: FeatureSetType;

  @ApiProperty({ enum: FeatureSetStatus })
  @IsEnum(FeatureSetStatus)
  status: FeatureSetStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  featureSelection?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  entitySpecification?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  materializationConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  servingConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  monitoringConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateFeatureSetDto extends FeatureSetDto {
  @ApiProperty()
  @IsUUID()
  featureStoreId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  featureIds?: string[];
}

export class UpdateFeatureSetDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: FeatureSetType })
  @IsOptional()
  @IsEnum(FeatureSetType)
  type?: FeatureSetType;

  @ApiPropertyOptional({ enum: FeatureSetStatus })
  @IsOptional()
  @IsEnum(FeatureSetStatus)
  status?: FeatureSetStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  featureSelection?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  entitySpecification?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  materializationConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  servingConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  monitoringConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class FeatureViewDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: FeatureViewType })
  @IsEnum(FeatureViewType)
  type: FeatureViewType;

  @ApiProperty({ enum: FeatureViewStatus })
  @IsEnum(FeatureViewStatus)
  status: FeatureViewStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  featureSelection?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  joinConfiguration?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  servingSpec?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  performanceConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateFeatureViewDto extends FeatureViewDto {
  @ApiProperty()
  @IsUUID()
  featureStoreId: string;

  @ApiProperty()
  @IsUUID()
  featureSetId: string;
}

export class UpdateFeatureViewDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: FeatureViewType })
  @IsOptional()
  @IsEnum(FeatureViewType)
  type?: FeatureViewType;

  @ApiPropertyOptional({ enum: FeatureViewStatus })
  @IsOptional()
  @IsEnum(FeatureViewStatus)
  status?: FeatureViewStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  featureSelection?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  joinConfiguration?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  servingSpec?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  performanceConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class TransformationDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: TransformationType })
  @IsEnum(TransformationType)
  type: TransformationType;

  @ApiProperty({ enum: TransformationStatus })
  @IsEnum(TransformationStatus)
  status: TransformationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  inputSchema?: Record<string, any>;

  @ApiProperty()
  @IsString()
  logic: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  outputSchema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  executionConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  schedulingConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  qualityConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  monitoringConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateTransformationDto extends TransformationDto {
  @ApiProperty()
  @IsUUID()
  outputFeatureId: string;
}

export class UpdateTransformationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: TransformationType })
  @IsOptional()
  @IsEnum(TransformationType)
  type?: TransformationType;

  @ApiPropertyOptional({ enum: TransformationStatus })
  @IsOptional()
  @IsEnum(TransformationStatus)
  status?: TransformationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  inputSchema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logic?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  outputSchema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  executionConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  schedulingConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  qualityConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  monitoringConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class OnlineFeatureRequestDto {
  @ApiProperty()
  @IsUUID()
  featureViewId: string;

  @ApiProperty()
  @IsObject()
  entityKeys: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  featureNames?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  defaultValues?: Record<string, any>;
}

export class BatchFeatureRequestDto {
  @ApiProperty()
  @IsUUID()
  featureViewId: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  entityRows: Array<Record<string, any>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  featureNames?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  defaultValues?: Record<string, any>;
}

export class FeatureIngestionDto {
  @ApiProperty()
  @IsUUID()
  featureId: string;

  @ApiProperty()
  @IsString()
  entityId: string;

  @ApiProperty()
  @IsString()
  entityType: string;

  @ApiProperty()
  @IsObject()
  value: any;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  eventTimestamp: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  createdTimestamp?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class BulkFeatureIngestionDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FeatureIngestionDto)
  features: FeatureIngestionDto[];
}