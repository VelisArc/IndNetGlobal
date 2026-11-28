import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsDate,
  IsNumber,
  IsArray,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AnalyticsPeriod, AnalyticsMetricType } from '../entities/search-analytics.entity';

export class SearchAnalyticsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  indexId?: string;

  @ApiPropertyOptional({ enum: AnalyticsPeriod })
  @IsOptional()
  @IsEnum(AnalyticsPeriod)
  period?: AnalyticsPeriod = AnalyticsPeriod.DAILY;

  @ApiPropertyOptional({ enum: AnalyticsMetricType, isArray: true })
  @IsOptional()
  @IsEnum(AnalyticsMetricType, { each: true })
  metricTypes?: AnalyticsMetricType[];

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dimensions?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(1000)
  limit?: number = 100;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'periodStart';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'ASC';
}

export class SearchAnalyticsResponseDto {
  @ApiProperty()
  periodStart: Date;

  @ApiProperty()
  periodEnd: Date;

  @ApiProperty()
  metricType: AnalyticsMetricType;

  @ApiProperty()
  value: number;

  @ApiPropertyOptional()
  dimensions?: Record<string, any>;

  @ApiPropertyOptional()
  breakdown?: Record<string, any>;
}

export class PopularQueriesDto {
  @ApiProperty()
  query: string;

  @ApiProperty()
  count: number;

  @ApiPropertyOptional()
  ctr?: number;

  @ApiPropertyOptional()
  avgPosition?: number;
}

export class NoResultsQueriesDto {
  @ApiProperty()
  query: string;

  @ApiProperty()
  count: number;

  @ApiPropertyOptional()
  suggestedCorrections?: string[];
}

export class SearchPerformanceDto {
  @ApiProperty()
  avgLatency: number;

  @ApiProperty()
  p50Latency: number;

  @ApiProperty()
  p95Latency: number;

  @ApiProperty()
  p99Latency: number;

  @ApiProperty()
  errorRate: number;

  @ApiProperty()
  cacheHitRate: number;
}

export class SearchUserBehaviorDto {
  @ApiProperty()
  uniqueUsers: number;

  @ApiProperty()
  uniqueSessions: number;

  @ApiProperty()
  queriesPerSession: number;

  @ApiProperty()
  avgSessionDuration: number;

  @ApiProperty()
  bounceRate: number;
}
