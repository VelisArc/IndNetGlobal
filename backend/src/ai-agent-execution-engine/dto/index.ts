export * from './execute-execution.dto';

import {
  IsString,
  IsOptional,
  IsObject,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsArray,
  IsDate,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum ExecutionTriggerType {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  WEBHOOK = 'webhook',
  API = 'api',
  AUTOMATION = 'automation',
  EVENT = 'event',
  BATCH = 'batch',
  WORKFLOW = 'workflow',
  PIPELINE = 'pipeline',
  CI_CD = 'ci_cd',
}

export enum ExecutionStatusType {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
  RETRYING = 'retrying',
  PAUSED = 'paused',
}

export enum QueueType {
  HIGH_PRIORITY = 'high_priority',
  STANDARD = 'standard',
  BATCH = 'batch',
  STREAMING = 'streaming',
  BACKGROUND = 'background',
}

export enum QueueStrategy {
  ROUND_ROBIN = 'round_robin',
  LEAST_CONNECTED = 'least_connected',
  PRIORITY = 'priority',
  WEIGHTED = 'weighted',
  FIFO = 'fifo',
  LIFO = 'lifo',
}

export class ExecuteExecutionDto {
  @IsString()
  installation_id: string;

  @IsString()
  name: string;

  @IsObject()
  input_data: Record<string, any>;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  context?: Record<string, any>;

  @IsOptional()
  @IsEnum(ExecutionTriggerType)
  trigger?: ExecutionTriggerType;

  @IsOptional()
  @IsNumber()
  priority?: number;

  @IsOptional()
  @IsString()
  correlation_id?: string;

  @IsOptional()
  @IsString()
  parent_execution_id?: string;

  @IsOptional()
  @IsObject()
  tags?: Record<string, string>;

  @IsOptional()
  @IsObject()
  retry_policy?: {
    max_attempts?: number;
    backoff_multiplier?: number;
    initial_delay_ms?: number;
    max_delay_ms?: number;
  };

  @IsOptional()
  @IsObject()
  timeout?: {
    enabled: boolean;
    max_duration_ms: number;
    warning_at_ms?: number;
  };

  @IsOptional()
  @IsObject()
  checkpoint?: {
    enabled: boolean;
    interval_ms?: number;
  };

  @IsOptional()
  @IsObject()
  streaming?: {
    enabled: boolean;
    chunk_size?: number;
    format?: 'json' | 'text' | 'binary';
  };

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  scheduled_at?: Date;

  @IsOptional()
  @IsNumber()
  timeout_ms?: number;

  @IsOptional()
  @IsObject()
  notifications?: {
    on_success?: boolean;
    on_failure?: boolean;
    channels?: {
      email?: string[];
      slack?: string[];
      webhook?: string[];
    };
  };
}

export class BatchExecuteDto {
  @IsString({ each: true })
  installations: Array<{
    installation_id: string;
    name: string;
    input_data: Record<string, any>;
    configuration?: Record<string, any>;
  }>;

  @IsOptional()
  @IsNumber()
  parallel?: number;

  @IsOptional()
  @IsBoolean()
  stop_on_error?: boolean;
}

export class CancelExecutionDto {
  @IsString()
  execution_id: string;
}

export class RescheduleExecutionDto {
  @IsDate()
  @Type(() => Date)
  scheduled_at: Date;

  @IsOptional()
  @IsString()
  timezone?: string;
}

export class ExecuteWorkflowDto {
  @IsString()
  workflow_id: string;

  @IsOptional()
  @IsEnum(ExecutionTriggerType)
  trigger?: ExecutionTriggerType;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @IsOptional()
  @IsString()
  run_as_user_id?: string;

  @IsOptional()
  @IsBoolean()
  dry_run?: boolean;
}

export class BulkStatusUpdateDto {
  @IsArray()
  updates: Array<{
    execution_id: string;
    status: ExecutionStatusType;
    reason?: string;
  }>;
}

export class CreateCheckpointDto {
  @IsObject()
  state: Record<string, any>;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  tags?: Record<string, string>;
}

export class ResumeFromCheckpointDto {
  @IsString()
  checkpoint_id: string;
}

export class ScaleExecutionDto {
  @IsOptional()
  @IsString()
  cpu?: string;

  @IsOptional()
  @IsString()
  memory?: string;

  @IsOptional()
  @IsString()
  storage?: string;

  @IsOptional()
  @IsNumber()
  gpu?: number;
}

export class BulkPauseDto {
  @IsArray()
  executionIds: string[];

  @IsOptional()
  @IsString()
  reason?: string;
}

export class BulkResumeDto {
  @IsArray()
  executionIds: string[];

  @IsOptional()
  @IsBoolean()
  resumeFromCheckpoint?: boolean;
}

export class BulkUpdateDto {
  @IsArray()
  updates: Array<{
    executionId: string;
    status: 'paused' | 'resumed' | 'terminated';
    reason?: string;
    duration?: number;
    resources?: {
      cpu?: string;
      memory?: string;
      gpu?: number;
    };
  }>;
}

export class CreateIntegrationDto {
  @IsString()
  name: string;

  @IsString()
  connectorType: string;

  @IsObject()
  config: Record<string, any>;

  @IsOptional()
  @IsString()
  webhookUrl?: string;

  @IsOptional()
  @IsArray()
  eventTypes?: string[];
}

export class TriggerWebhookDto {
  @IsString()
  eventType: string;

  @IsObject()
  payload: Record<string, any>;

  @IsOptional()
  @IsString()
  timestamp?: string;
}

export class TriggerSyncDto {
  @IsString()
  resourceType: string;

  @IsOptional()
  @IsString()
  resourceId?: string;

  @IsOptional()
  @IsObject()
  options?: {
    incremental?: boolean;
    full?: boolean;
    since?: string;
  };
}

export class GenerateReportDto {
  @IsEnum(['performance', 'cost', 'usage', 'custom'])
  type: 'performance' | 'cost' | 'usage' | 'custom';

  @IsObject()
  filters: {
    startTime: string;
    endTime: string;
    status?: string[];
    templateId?: string;
    executionId?: string;
  };

  @IsOptional()
  @IsEnum(['json', 'csv', 'pdf'])
  format?: 'json' | 'csv' | 'pdf';

  @IsOptional()
  @IsEnum(['sum', 'avg', 'min', 'max', 'count'])
  aggregations?: 'sum' | 'avg' | 'min' | 'max' | 'count';
}

export class CompareExecutionsDto {
  @IsArray()
  executionIds: string[];

  @IsOptional()
  @IsArray()
  dimensions?: string[];
}

export class SetBudgetDto {
  @IsNumber()
  monthlyBudgetUsd: number;

  @IsOptional()
  @IsNumber()
  warningThreshold?: number;

  @IsOptional()
  @IsNumber()
  criticalThreshold?: number;

  @IsOptional()
  @IsObject()
  alertChannels?: {
    email?: string[];
    slack?: string[];
    webhook?: string[];
  };
}

export class OptimizeExecutionDto {
  @IsEnum(['pause_non_essential', 'scale_down', 'cancel_high_cost', 'optimize_templates'])
  action: 'pause_non_essential' | 'scale_down' | 'cancel_high_cost' | 'optimize_templates';

  @IsOptional()
  @IsEnum(['all', 'specific'])
  scope?: 'all' | 'specific';

  @IsOptional()
  @IsArray()
  executionIds?: string[];

  @IsOptional()
  @IsNumber()
  threshold?: number;
}