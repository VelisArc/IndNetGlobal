import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import { IsString, IsOptional, IsEnum, IsObject, IsArray, IsDecimal, IsBoolean, IsInt } from 'class-validator';
import { Type } from 'class-transformer';
import {
  QueryStatus,
} from '../entities';

export class UpdateQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  natural_language_query?: string;

  @ApiPropertyOptional({ enum: QueryStatus })
  @IsOptional()
  @IsEnum(QueryStatus)
  status?: QueryStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  generated_sql?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  results?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  columns?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  row_count?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  execution_time_ms?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  error_message?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  confidence_score?: number;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  suggested_visualizations?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_favorite?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tags?: string;
}
