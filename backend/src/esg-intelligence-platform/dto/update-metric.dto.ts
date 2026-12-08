import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsDecimal,
  IsDate,
  IsObject,
  IsArray,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ESGMetricStatus,
  ESGDataSource,
} from '../entities';

export class UpdateMetricDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: ESGMetricStatus })
  @IsOptional()
  @IsEnum(ESGMetricStatus)
  status?: ESGMetricStatus;

  @ApiPropertyOptional({ enum: ESGDataSource })
  @IsOptional()
  @IsEnum(ESGDataSource)
  data_source?: ESGDataSource;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  unit_of_measure?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  current_value?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  target_value?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  baseline_value?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  measurement_date?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  target_date?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  calculation_methodology?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  data_points?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  thresholds?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  reporting_frameworks?: any;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  owners?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  update_frequency_days?: number;
}
