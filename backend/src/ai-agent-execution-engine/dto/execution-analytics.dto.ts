import {
  IsString,
  IsOptional,
  IsNumber,
  IsEnum,
  IsArray, IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ExecutionStatus } from '../entities/ai-agent-execution.entity';

export enum MetricType {
  DURATION = 'duration',
  COST = 'cost',
  ERROR_COUNT = 'error_count',
  CPU_TIME = 'cpu_time',
  MEMORY = 'memory',
  NETWORK_IN = 'network_in',
  NETWORK_OUT = 'network_out',
  TOTAL_TOKENS = 'total_tokens',
  SUCCESS_RATE = 'success_rate',
}

export enum SortOrder {
  ASC = 'ASC',
  DESC = 'DESC',
}

export class AnalyticsFilterDto {
  @IsOptional()
  @IsEnum(MetricType)
  metricType?: MetricType;

  @IsOptional()
  @IsString()
  executionId?: string;

  @IsOptional()
  @IsEnum(ExecutionStatus)
  status?: ExecutionStatus;

  @IsOptional()
  @IsString()
  trigger?: string;

  @IsOptional()
  @IsNumber()
  days?: number = 30;

  @IsOptional()
  @IsNumber()
  limit?: number = 50;

  @IsOptional()
  @IsString()
  sortBy?: string;

  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder?: SortOrder = SortOrder.DESC;

  @IsOptional()
  @IsBoolean()
  useCache?: boolean = true;
}

export class TrendQueryDto {
  @IsOptional()
  @IsNumber()
  periodDays?: number = 30;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  statuses?: ExecutionStatus[];
}

export class CostAnalysisQueryDto {
  @IsOptional()
  @IsNumber()
  periodDays?: number = 30;

  @IsOptional()
  @IsBoolean()
  includeDailyBreakdown?: boolean = true;
}

export class ResourceUtilizationQueryDto {
  @IsOptional()
  @IsString()
  region?: string;

  @IsOptional()
  @IsBoolean()
  includeUtilization?: boolean = true;
}

export class PerformanceAnalysisQueryDto {
  @IsOptional()
  @IsNumber()
  periodDays?: number = 30;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  metrics?: MetricType[];

  @IsOptional()
  @IsNumber()
  topN?: number = 10;
}

// Re-export ExecutionStatus from entity
export { ExecutionStatus } from '../entities/ai-agent-execution.entity';