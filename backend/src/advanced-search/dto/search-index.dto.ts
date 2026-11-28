import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsBoolean,
  IsNumber,
  IsArray,
  ValidateNested,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  SearchIndexType,
  SearchIndexStatus,
  SearchEngine,
} from '../entities/search-index.entity';

export class EngineConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  hosts?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  apiKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  indexName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  ssl?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  custom?: Record<string, any>;
}

export class MappingPropertyDto {
  @ApiProperty()
  @IsString()
  type: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  analyzer?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  searchAnalyzer?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  fields?: Record<string, MappingPropertyDto>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  properties?: Record<string, MappingPropertyDto>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  index?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  store?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  custom?: Record<string, any>;
}

export class CreateSearchIndexDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: SearchIndexType })
  @IsEnum(SearchIndexType)
  type: SearchIndexType;

  @ApiProperty({ enum: SearchEngine })
  @IsEnum(SearchEngine)
  engine: SearchEngine;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EngineConfigDto)
  engineConfig?: EngineConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  mapping?: Record<string, MappingPropertyDto>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  analysisConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isRealtime?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(3600)
  syncIntervalSeconds?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  synonyms?: string[][];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  stopWords?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rankingRules?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  filterableAttributes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sortableAttributes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  searchableAttributes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  distinctAttribute?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  typoTolerance?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  faceting?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateSearchIndexDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  engineConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  mapping?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  analysisConfig?: Record<string, any>;

  @ApiPropertyOptional({ enum: SearchIndexStatus })
  @IsOptional()
  @IsEnum(SearchIndexStatus)
  status?: SearchIndexStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isRealtime?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(3600)
  syncIntervalSeconds?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  synonyms?: string[][];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  stopWords?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rankingRules?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  filterableAttributes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sortableAttributes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  searchableAttributes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  distinctAttribute?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  typoTolerance?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  faceting?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class SearchIndexQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: SearchIndexType })
  @IsOptional()
  @IsEnum(SearchIndexType)
  type?: SearchIndexType;

  @ApiPropertyOptional({ enum: SearchEngine })
  @IsOptional()
  @IsEnum(SearchEngine)
  engine?: SearchEngine;

  @ApiPropertyOptional({ enum: SearchIndexStatus })
  @IsOptional()
  @IsEnum(SearchIndexStatus)
  status?: SearchIndexStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isRealtime?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  createdById?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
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
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class ReindexDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  fullReindex?: boolean = false;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  documentIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;
}

export class BulkIndexDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  documents: Record<string, any>[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  upsert?: boolean = true;
}