import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  ValidateNested,
  IsArray,
  IsBoolean,
  IsNumber,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DatasetType,
  DatasetStatus,
} from '../entities/dataset.entity';

export class DatasetColumnDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ enum: ['string', 'number', 'boolean', 'date', 'datetime', 'json', 'array', 'uuid'] })
  @IsString()
  type: string;

  @ApiProperty()
  @IsBoolean()
  nullable: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPrimaryKey?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isForeignKey?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  references?: { table: string; column: string };
}

export class DatasetPartitioningDto {
  @ApiProperty({ enum: ['range', 'list', 'hash'] })
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  column: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  partitions: Array<{ name: string; range?: string; values?: any[] }>;
}

export class DatasetIndexDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  columns: string[];

  @ApiProperty({ enum: ['btree', 'hash', 'gin', 'gist'] })
  @IsString()
  type: string;

  @ApiProperty()
  @IsBoolean()
  isUnique: boolean;
}

export class DatasetRefreshPolicyDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ enum: ['manual', 'hourly', 'daily', 'weekly', 'monthly', 'realtime'] })
  @IsString()
  frequency: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  schedule?: string; // cron expression for custom schedules

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  incremental?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  watermarkColumn?: string;
}

export class DatasetLineageDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  upstream?: Array<{
    datasetId: string;
    datasetName: string;
    relationship: string;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  downstream?: Array<{
    datasetId: string;
    datasetName: string;
    relationship: string;
  }>;
}

export class DatasetQualityMetricsDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  completeness: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  uniqueness: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  validity: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  consistency: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  timeliness: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  accuracy: number;
}

export class DatasetMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owner?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relatedDatasets?: string[];

  @ApiPropertyOptional({ enum: ['public', 'internal', 'confidential', 'restricted'] })
  @IsOptional()
  @IsString()
  dataClassification?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceTags?: string[];
}

export class CreateDatasetDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DatasetType })
  @IsEnum(DatasetType)
  type: DatasetType;

  @ApiPropertyOptional({ enum: DatasetStatus })
  @IsOptional()
  @IsEnum(DatasetStatus)
  status?: DatasetStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sourceConnectionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sourceTable?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  query?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DatasetColumnDto)
  columns?: DatasetColumnDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  sampleData?: Array<Record<string, any>>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DatasetPartitioningDto)
  partitioning?: DatasetPartitioningDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DatasetIndexDto)
  indexes?: DatasetIndexDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DatasetRefreshPolicyDto)
  refreshPolicy?: DatasetRefreshPolicyDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DatasetLineageDto)
  lineage?: DatasetLineageDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DatasetQualityMetricsDto)
  qualityMetrics?: DatasetQualityMetricsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DatasetMetadataDto)
  metadata?: DatasetMetadataDto;
}

export class UpdateDatasetDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: DatasetType })
  @IsOptional()
  @IsEnum(DatasetType)
  type?: DatasetType;

  @ApiPropertyOptional({ enum: DatasetStatus })
  @IsOptional()
  @IsEnum(DatasetStatus)
  status?: DatasetStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sourceConnectionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sourceTable?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  query?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DatasetColumnDto)
  columns?: DatasetColumnDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  sampleData?: Array<Record<string, any>>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DatasetPartitioningDto)
  partitioning?: DatasetPartitioningDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DatasetIndexDto)
  indexes?: DatasetIndexDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DatasetRefreshPolicyDto)
  refreshPolicy?: DatasetRefreshPolicyDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DatasetLineageDto)
  lineage?: DatasetLineageDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DatasetQualityMetricsDto)
  qualityMetrics?: DatasetQualityMetricsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DatasetMetadataDto)
  metadata?: DatasetMetadataDto;
}

export class TestDatasetDto {
  @ApiProperty({ enum: DatasetType })
  @IsEnum(DatasetType)
  type: DatasetType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sourceConnectionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sourceTable?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  query?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DatasetColumnDto)
  columns?: DatasetColumnDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  connectionConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  credentials?: Record<string, any>;
}

export class DatasetQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: DatasetType })
  @IsOptional()
  @IsEnum(DatasetType)
  type?: DatasetType;

  @ApiPropertyOptional({ enum: DatasetStatus })
  @IsOptional()
  @IsEnum(DatasetStatus)
  status?: DatasetStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sourceConnectionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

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