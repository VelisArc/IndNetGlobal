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
  DataSourceStatus,
  AuthType,
} from '../entities';

export class UpdateDataSourceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: DataSourceStatus })
  @IsOptional()
  @IsEnum(DataSourceStatus)
  status?: DataSourceStatus;

  @ApiPropertyOptional({ enum: AuthType })
  @IsOptional()
  @IsEnum(AuthType)
  auth_type?: AuthType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  connection_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  auth_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  sync_config?: any;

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
  endpoint_url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  sync_frequency_minutes?: number;
}
