import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ESGPillar, ESGMetricCategory, ESGMetricStatus } from '../entities';

export class ListMetricsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ESGPillar })
  @IsOptional()
  @IsEnum(ESGPillar)
  pillar?: ESGPillar;

  @ApiPropertyOptional({ enum: ESGMetricCategory })
  @IsOptional()
  @IsEnum(ESGMetricCategory)
  category?: ESGMetricCategory;

  @ApiPropertyOptional({ enum: ESGMetricStatus })
  @IsOptional()
  @IsEnum(ESGMetricStatus)
  status?: ESGMetricStatus;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number;
}
