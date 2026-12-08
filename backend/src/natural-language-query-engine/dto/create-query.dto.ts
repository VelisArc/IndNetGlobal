import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import { IsString, IsOptional, IsEnum, IsObject, IsArray, IsDecimal, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import {
  QueryType,
  QueryStatus,
  DataSourceType,
} from '../entities';

export class CreateQueryDto {
  @ApiProperty()
  @IsString()
  natural_language_query: string;

  @ApiProperty({ enum: QueryType })
  @IsEnum(QueryType)
  query_type: QueryType;

  @ApiPropertyOptional({ enum: QueryStatus })
  @IsOptional()
  @IsEnum(QueryStatus)
  status?: QueryStatus;

  @ApiPropertyOptional({ enum: DataSourceType, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(DataSourceType, { each: true })
  data_sources?: DataSourceType[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  schema_context?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  query_parameters?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tags?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_favorite?: boolean;
}
