import {
  IsString,
  IsOptional,
  IsObject,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsDate,
  IsArray,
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
}

export enum WorkerStatusType {
  ONLINE = 'online',
  OFFLINE = 'offline',
  BUSY = 'busy',
  MAINTENANCE = 'maintenance',
  ERROR = 'error',
  SHUTTING_DOWN = 'shutting_down',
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
}

export class WorkerRegisterDto {
  @IsString()
  name: string;

  @IsString()
  region: string;

  @IsOptional()
  @IsString()
  organization_id?: string;

  @IsObject()
  capabilities: {
    cpu_cores: number;
    memory_gb: number;
    gpu?: { type: string; memory_gb: number };
    storage_gb: number;
    max_concurrent_executions: number;
    supported_languages: string[];
    runtime_versions: Record<string, string>;
  };

  @IsOptional()
  @IsObject()
  network_info?: {
    ip_address?: string;
    public_ip?: string;
    port?: number;
    protocol?: string;
  };
}

export class HeartbeatUpdateDto {
  @IsOptional()
  @IsNumber()
  cpu_percent?: number;

  @IsOptional()
  @IsNumber()
  memory_percent?: number;

  @IsOptional()
  @IsNumber()
  storage_percent?: number;

  @IsOptional()
  @IsNumber()
  active_executions?: number;

  @IsOptional()
  @IsNumber()
  pending_tasks?: number;
}