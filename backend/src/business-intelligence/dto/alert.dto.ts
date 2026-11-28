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
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AlertType,
  AlertCondition,
  AlertSeverity,
  AlertStatus,
  AlertFrequency,
} from '../entities/alert.entity';

export class AlertConditionDto {
  @ApiProperty()
  @IsString()
  metric: string;

  @ApiProperty({ enum: AlertCondition })
  @IsEnum(AlertCondition)
  operator: AlertCondition;

  @ApiProperty()
  @IsNumber()
  value: number | string | [number, number];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  timeWindow?: {
    value: number;
    unit: 'seconds' | 'minutes' | 'hours' | 'days' | 'weeks';
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  groupBy?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @ApiPropertyOptional({ enum: ['zscore', 'iqr', 'isolation_forest', 'prophet', 'arima', 'custom'] })
  @IsOptional()
  @IsString()
  algorithm?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  sensitivity?: number;

  @ApiPropertyOptional({ enum: ['daily', 'weekly', 'monthly', 'yearly'] })
  @IsOptional()
  @IsString()
  seasonality?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  trainingWindow?: number;

  @ApiPropertyOptional({ enum: ['increasing', 'decreasing', 'any'] })
  @IsOptional()
  @IsString()
  trendDirection?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  minDataPoints?: number;
}

export class AlertNotificationDto {
  @ApiProperty({ enum: ['email', 'webhook', 'slack', 'teams', 'sms', 'push', 'in_app'] })
  @IsString()
  channel: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  template?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  conditions?: Record<string, any>;

  @ApiPropertyOptional({ enum: AlertSeverity, isArray: true })
  @IsOptional()
  @IsEnum(AlertSeverity, { each: true })
  severity?: AlertSeverity[];
}

export class AlertEscalationLevelDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  delayMinutes: number;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  channels: Array<{
    channel: 'email' | 'webhook' | 'slack' | 'teams' | 'sms' | 'push' | 'in_app';
    config: Record<string, any>;
    recipients: string[];
  }>;

  @ApiProperty()
  @IsBoolean()
  requireAcknowledgment: boolean;

  @ApiProperty()
  @IsBoolean()
  autoResolve: boolean;
}

export class AlertEscalationDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AlertEscalationLevelDto)
  levels: AlertEscalationLevelDto[];

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(10)
  maxEscalations: number;
}

export class AlertSuppressionRuleDto {
  @ApiProperty({ enum: ['time', 'maintenance', 'dependency', 'manual'] })
  @IsString()
  type: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;
}

export class AlertSuppressionDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AlertSuppressionRuleDto)
  rules: AlertSuppressionRuleDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  suppressForMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxSuppressionsPerHour?: number;
}

export class AlertMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  runbookUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dashboardUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relatedAlerts?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owner?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  team?: string;
}

export class CreateAlertDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: AlertType })
  @IsEnum(AlertType)
  type: AlertType;

  @ApiPropertyOptional({ enum: AlertSeverity })
  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: AlertSeverity;

  @ApiPropertyOptional({ enum: AlertStatus })
  @IsOptional()
  @IsEnum(AlertStatus)
  status?: AlertStatus;

  @ApiProperty()
  @ValidateNested()
  @Type(() => AlertConditionDto)
  condition: AlertConditionDto;

  @ApiPropertyOptional({ enum: AlertFrequency })
  @IsOptional()
  @IsEnum(AlertFrequency)
  frequency?: AlertFrequency;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AlertNotificationDto)
  notifications?: AlertNotificationDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AlertEscalationDto)
  escalation?: AlertEscalationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AlertSuppressionDto)
  suppression?: AlertSuppressionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AlertMetadataDto)
  metadata?: AlertMetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  reportId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  dashboardId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  widgetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string;
}

export class UpdateAlertDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: AlertType })
  @IsOptional()
  @IsEnum(AlertType)
  type?: AlertType;

  @ApiPropertyOptional({ enum: AlertSeverity })
  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: AlertSeverity;

  @ApiPropertyOptional({ enum: AlertStatus })
  @IsOptional()
  @IsEnum(AlertStatus)
  status?: AlertStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AlertConditionDto)
  condition?: AlertConditionDto;

  @ApiPropertyOptional({ enum: AlertFrequency })
  @IsOptional()
  @IsEnum(AlertFrequency)
  frequency?: AlertFrequency;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AlertNotificationDto)
  notifications?: AlertNotificationDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AlertEscalationDto)
  escalation?: AlertEscalationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AlertSuppressionDto)
  suppression?: AlertSuppressionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AlertMetadataDto)
  metadata?: AlertMetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  reportId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  dashboardId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  widgetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string;
}

export class AcknowledgeAlertDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}

export class TestAlertDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;
}

export class AlertQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: AlertType })
  @IsOptional()
  @IsEnum(AlertType)
  type?: AlertType;

  @ApiPropertyOptional({ enum: AlertSeverity })
  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: AlertSeverity;

  @ApiPropertyOptional({ enum: AlertStatus })
  @IsOptional()
  @IsEnum(AlertStatus)
  status?: AlertStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  reportId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  dashboardId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  acknowledgedById?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  widgetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string;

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
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}
