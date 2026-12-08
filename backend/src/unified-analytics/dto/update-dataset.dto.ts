import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  DatasetStatus,
  RefreshFrequency,
} from '../entities';

export class UpdateDatasetDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dataset_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: DatasetStatus })
  @IsOptional()
  @IsEnum(DatasetStatus)
  status?: DatasetStatus;

  @ApiPropertyOptional({ enum: RefreshFrequency })
  @IsOptional()
  @IsEnum(RefreshFrequency)
  refresh_frequency?: RefreshFrequency;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  source_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  schema_definition?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  columns?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  metrics?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  dimensions?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  partitioning_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  storage_config?: any;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owner_team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  steward_team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  data_source_url?: string;
}
