import { IsOptional, IsDate, IsEnum, IsUUID, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class UsageAnalyticsQueryDto {
  @IsOptional()
  @IsUUID()
  apiDefinitionId?: string;

  @IsOptional()
  @IsUUID()
  apiVersionId?: string;

  @IsOptional()
  @IsUUID()
  endpointId?: string;

  @IsOptional()
  @IsUUID()
  subscriptionId?: string;

  @IsOptional()
  @IsUUID()
  apiKeyId?: string;

  @IsDate()
  @Type(() => Date)
  dateFrom: Date;

  @IsDate()
  @Type(() => Date)
  dateTo: Date;

  @IsOptional()
  @IsIn(['hour', 'day', 'week', 'month'])
  groupBy?: 'hour' | 'day' | 'week' | 'month';
}

export class PerformanceAnalyticsQueryDto {
  @IsOptional()
  @IsUUID()
  apiDefinitionId?: string;

  @IsOptional()
  @IsUUID()
  endpointId?: string;

  @IsDate()
  @Type(() => Date)
  dateFrom: Date;

  @IsDate()
  @Type(() => Date)
  dateTo: Date;
}

export class ConsumerAnalyticsQueryDto {
  @IsUUID()
  subscriptionId: string;

  @IsDate()
  @Type(() => Date)
  dateFrom: Date;

  @IsDate()
  @Type(() => Date)
  dateTo: Date;
}

export class RealtimeMetricsQueryDto {
  @IsOptional()
  @IsUUID()
  apiDefinitionId?: string;
}
