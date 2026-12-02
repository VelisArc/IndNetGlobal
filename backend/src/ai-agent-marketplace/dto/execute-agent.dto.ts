import { IsString, IsOptional, IsEnum, IsObject, IsUUID, ValidateNested, IsNumber, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { ExecutionTrigger } from '../entities/ai-agent-execution.entity';

export class ExecuteAgentDto {
  @IsUUID()
  installationId: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsEnum(ExecutionTrigger)
  @IsOptional()
  trigger?: ExecutionTrigger;

  @IsObject()
  @IsOptional()
  input?: Record<string, any>;

  @IsObject()
  @IsOptional()
  configuration?: Record<string, any>;

  @IsObject()
  @IsOptional()
  context?: {
    conversationId?: string;
    sessionId?: string;
    traceId?: string;
    spanId?: string;
    parentExecutionId?: string;
    rootExecutionId?: string;
    chainId?: string;
    stepIndex?: number;
    totalSteps?: number;
    variables?: Record<string, any>;
    secrets?: string[];
    environmentVariables?: Record<string, string>;
  };

  @IsObject()
  @IsOptional()
  retryPolicy?: {
    maxRetries: number;
    backoffMultiplier: number;
    initialDelay: number;
    maxDelay: number;
    retryableErrors: string[];
    nonRetryableErrors: string[];
  };

  @IsObject()
  @IsOptional()
  checkpoint?: {
    enabled: boolean;
    interval: number;
    resumeFromCheckpoint?: boolean;
  };

  @IsObject()
  @IsOptional()
  streaming?: {
    enabled: boolean;
  };

  @IsString()
  @IsOptional()
  correlationId?: string;
}

export class StreamExecutionDto {
  @IsUUID()
  executionId: string;

  @IsObject()
  @IsOptional()
  input?: Record<string, any>;
}

export class CancelExecutionDto {
  @IsUUID()
  executionId: string;

  @IsString()
  @IsOptional()
  reason?: string;
}

export class RetryExecutionDto {
  @IsUUID()
  executionId: string;

  @IsBoolean()
  @IsOptional()
  fromCheckpoint?: boolean;
}

export class GetExecutionLogsDto {
  @IsUUID()
  executionId: string;

  @IsNumber()
  @IsOptional()
  limit?: number;

  @IsNumber()
  @IsOptional()
  offset?: number;

  @IsEnum(['debug', 'info', 'warn', 'error', 'fatal'])
  @IsOptional()
  level?: 'debug' | 'info' | 'warn' | 'error' | 'fatal';
}

export class GetExecutionMetricsDto {
  @IsUUID()
  installationId: string;

  @IsString()
  @IsOptional()
  startDate?: string;

  @IsString()
  @IsOptional()
  endDate?: string;

  @IsEnum(['hour', 'day', 'week', 'month'])
  @IsOptional()
  granularity?: 'hour' | 'day' | 'week' | 'month';
}