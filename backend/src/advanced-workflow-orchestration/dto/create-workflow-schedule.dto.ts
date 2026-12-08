import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  ValidateNested,
  IsNumber,
  IsBoolean,
  IsUUID,
  Min,
  Max,
  IsDateString,
  IsArray,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ScheduleType, ScheduleStatus } from '../entities/workflow-schedule.entity';

export class ScheduleRetryPolicyDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  @Type(() => Number)
  maxRetries?: number = 3;

  @IsOptional()
  @IsNumber()
  @Min(100)
  @Type(() => Number)
  initialDelayMs?: number = 5000;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  @Type(() => Number)
  maxDelayMs?: number = 300000;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10)
  @Type(() => Number)
  backoffMultiplier?: number = 2;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  retryableErrors?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  nonRetryableErrors?: string[];
}

export class ScheduleExecutionWindowDto {
  @IsString()
  startTime: string;

  @IsString()
  endTime: string;

  @IsString()
  timezone: string;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  daysOfWeek?: number[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  excludedDates?: string[];
}

export class ScheduleConcurrencyControlDto {
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  maxConcurrentExecutions?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  queueLimit?: number = 100;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  @Type(() => Number)
  queueTimeoutMs?: number = 3600000;

  @IsOptional()
  @IsBoolean()
  skipIfRunning?: boolean = false;
}

export class NotificationConfigDto {
  @IsString()
  type: string;

  @IsObject()
  config: Record<string, any>;
}

export class ScheduleNotificationsDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => NotificationConfigDto)
  onSuccess?: NotificationConfigDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => NotificationConfigDto)
  onFailure?: NotificationConfigDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => NotificationConfigDto)
  onTimeout?: NotificationConfigDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => NotificationConfigDto)
  onSkipped?: NotificationConfigDto[];
}

export class ScheduleInputTemplateDto {
  @IsString()
  template: string;

  @IsObject()
  variables: Record<string, { type: string; default?: any; required?: boolean }>;
}

export class ScheduleTriggerEventDto {
  @IsString()
  eventType: string;

  @IsString()
  source: string;

  @IsOptional()
  @IsObject()
  filter?: Record<string, any>;

  @IsOptional()
  @IsString()
  correlationId?: string;
}

export class ScheduleWebhookConfigDto {
  @IsString()
  path: string;

  @IsString()
  method: 'POST' | 'PUT' | 'PATCH';

  @IsOptional()
  @IsString()
  secret?: string;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @IsOptional()
  @IsObject()
  payloadMapping?: Record<string, string>;

  @IsOptional()
  @IsObject()
  responseMapping?: Record<string, string>;
}

export class CreateWorkflowScheduleDto {
  @IsUUID()
  workflowDefinitionId: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ScheduleType)
  scheduleType: ScheduleType;

  @IsOptional()
  @IsEnum(ScheduleStatus)
  status?: ScheduleStatus;

  @IsOptional()
  @IsString()
  cronExpression?: string;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  @Type(() => Number)
  intervalMs?: number;

  @IsOptional()
  @IsDateString()
  oneTimeRunAt?: string;

  @IsOptional()
  @IsString()
  timezone?: string = 'UTC';

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleTriggerEventDto)
  triggerEvent?: ScheduleTriggerEventDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleWebhookConfigDto)
  webhookConfig?: ScheduleWebhookConfigDto;

  @IsOptional()
  @IsObject()
  defaultInput?: Record<string, any>;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleInputTemplateDto)
  inputTemplate?: ScheduleInputTemplateDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleRetryPolicyDto)
  retryPolicy?: ScheduleRetryPolicyDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleExecutionWindowDto)
  executionWindow?: ScheduleExecutionWindowDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleConcurrencyControlDto)
  concurrencyControl?: ScheduleConcurrencyControlDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleNotificationsDto)
  notifications?: ScheduleNotificationsDto;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  maxRuns?: number;
}

export class UpdateWorkflowScheduleDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ScheduleStatus)
  status?: ScheduleStatus;

  @IsOptional()
  @IsString()
  cronExpression?: string;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  @Type(() => Number)
  intervalMs?: number;

  @IsOptional()
  @IsDateString()
  oneTimeRunAt?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleTriggerEventDto)
  triggerEvent?: ScheduleTriggerEventDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleWebhookConfigDto)
  webhookConfig?: ScheduleWebhookConfigDto;

  @IsOptional()
  @IsObject()
  defaultInput?: Record<string, any>;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleInputTemplateDto)
  inputTemplate?: ScheduleInputTemplateDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleRetryPolicyDto)
  retryPolicy?: ScheduleRetryPolicyDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleExecutionWindowDto)
  executionWindow?: ScheduleExecutionWindowDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleConcurrencyControlDto)
  concurrencyControl?: ScheduleConcurrencyControlDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleNotificationsDto)
  notifications?: ScheduleNotificationsDto;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  maxRuns?: number;
}

export class WorkflowScheduleQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(ScheduleType)
  scheduleType?: ScheduleType;

  @IsOptional()
  @IsEnum(ScheduleStatus)
  status?: ScheduleStatus;

  @IsOptional()
  @IsUUID()
  workflowDefinitionId?: string;

  @IsOptional()
  @IsBoolean()
  includeExecutions?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  offset?: number = 0;

  @IsOptional()
  @IsString()
  sortBy?: 'createdAt' | 'updatedAt' | 'name' | 'nextRunAt' | 'runCount';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}

export class ScheduleExecutionQueryDto {
  @IsOptional()
  @IsUUID()
  scheduleId?: string;

  @IsOptional()
  @IsUUID()
  workflowExecutionId?: string;

  @IsOptional()
  @IsString()
  status?: 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | 'timeout' | 'cancelled';

  @IsOptional()
  @IsString()
  triggerSource?: 'scheduled' | 'webhook' | 'event' | 'manual' | 'retry';

  @IsOptional()
  @IsDateString()
  startedAfter?: string;

  @IsOptional()
  @IsDateString()
  startedBefore?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  offset?: number = 0;

  @IsOptional()
  @IsString()
  sortBy?: 'startedAt' | 'completedAt' | 'durationMs';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}
