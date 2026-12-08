import {
  IsString,
  IsOptional,
  IsEnum,
  IsArray,
  ValidateNested,
  IsObject,
  IsNumber,
  IsBoolean,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PerformanceMetricType, PerformanceMetricGranularity } from '../entities/workflow-performance-metric.entity';

export class WorkflowPerformanceMetricDto {
  @IsString()
  templateId: string;

  @IsOptional()
  @IsString()
  versionId?: string;

  @IsOptional()
  @IsString()
  executionId?: string;

  @IsEnum(PerformanceMetricType)
  metricType: PerformanceMetricType;

  @IsEnum(PerformanceMetricGranularity)
  granularity: PerformanceMetricGranularity;

  @IsNumber()
  value: number;

  @IsOptional()
  @IsObject()
  dimensions?: Record<string, any>;

  @IsOptional()
  @IsString()
  unit?: string;
}

export class PerformanceQueryDto {
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @IsOptional()
  @IsUUID()
  versionId?: string;

  @IsOptional()
  @IsUUID()
  executionId?: string;

  @IsOptional()
  @IsEnum(PerformanceMetricType)
  metricType?: PerformanceMetricType;

  @IsOptional()
  @IsEnum(PerformanceMetricGranularity)
  granularity?: PerformanceMetricGranularity;

  @IsOptional()
  @Type(() => Date)
  fromDate?: Date;

  @IsOptional()
  @Type(() => Date)
  toDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  limit?: number = 100;

  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number = 0;
}

export class PerformanceSummaryDto {
  @IsString()
  templateId: string;

  @IsOptional()
  @IsString()
  versionId?: string;

  @IsObject()
  metrics: Record<PerformanceMetricType, { avg: number; min: number; max: number; count: number }>;

  @IsOptional()
  @IsObject()
  trends?: Record<string, number[]>;
}