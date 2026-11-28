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
  IsDate,
  IsDecimal,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PerformanceMetricType,
  PerformancePeriodType,
  PerformanceTrend,
} from '../entities/supplier-portal-performance.entity';

export class CreatePerformanceDto {
  @ApiProperty({ enum: PerformanceMetricType })
  @IsEnum(PerformanceMetricType)
  metricType: PerformanceMetricType;

  @ApiProperty({ enum: PerformancePeriodType })
  @IsEnum(PerformancePeriodType)
  periodType: PerformancePeriodType;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  periodStart: Date;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  periodEnd: Date;

  @ApiProperty()
  @IsNumber()
  @IsDecimal()
  value: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @IsDecimal()
  target?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @IsDecimal()
  benchmark?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @IsDecimal()
  previousPeriodValue?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  breakdown?: Record<string, number>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  details?: {
    totalOrders?: number;
    onTimeOrders?: number;
    totalLines?: number;
    accurateLines?: number;
    rejectedLines?: number;
    avgResponseTimeHours?: number;
    totalIssues?: number;
    resolvedIssues?: number;
    avgResolutionTimeHours?: number;
    sampleSize?: number;
    dataQualityScore?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    tags?: string[];
    dataSource?: string;
    calculationMethod?: string;
    confidenceLevel?: number;
    customFields?: Record<string, any>;
  };

  @ApiProperty()
  @IsUUID()
  supplierId: string;
}

export class PerformanceQueryDto {
  @ApiPropertyOptional({ enum: PerformanceMetricType })
  @IsOptional()
  @IsEnum(PerformanceMetricType)
  metricType?: PerformanceMetricType;

  @ApiPropertyOptional({ enum: PerformancePeriodType })
  @IsOptional()
  @IsEnum(PerformancePeriodType)
  periodType?: PerformancePeriodType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  periodStartFrom?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  periodStartTo?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  periodEndFrom?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  periodEndTo?: Date;

  @ApiPropertyOptional({ enum: PerformanceTrend })
  @IsOptional()
  @IsEnum(PerformanceTrend)
  trend?: PerformanceTrend;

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
  sortBy?: string = 'periodEnd';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}