import {
  IsString,
  IsOptional,
  IsBoolean,
  IsObject,
  IsNumber,
  IsEnum,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ExecutionStatus } from '../entities/ai-agent-execution.entity';

export enum LifecycleActionType {
  PAUSE = 'pause',
  RESUME = 'resume',
  TERMINATE = 'terminate',
  SCALE = 'scale',
  ATTACH_WORKERS = 'attach_workers',
}

export class PauseExecutionDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class ResumeExecutionDto {
  @IsOptional()
  @IsBoolean()
  resumeFromCheckpoint?: boolean = false;
}

export class TerminateExecutionDto {
  @IsOptional()
  @IsBoolean()
  force?: boolean = false;
  
  @IsOptional()
  @IsString()
  reason?: string;
  
  @IsOptional()
  @IsBoolean()
  drainWorkers?: boolean = false;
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

export class AttachWorkersDto {
  @IsString({ each: true })
  workerIds: string[];
}

export class BulkLifecycleDto {
  @IsString({ each: true })
  executionIds: string[];
  
  @IsOptional()
  @IsString()
  reason?: string;
  
  @IsOptional()
  @IsBoolean()
  resumeFromCheckpoint?: boolean = false;
}

export class LifecycleHookDto {
  @IsEnum(LifecycleActionType)
  actionType: LifecycleActionType;
  
  @IsOptional()
  @IsObject()
  config: Record<string, any>;
}

export class WebhookSubscriptionDto {
  @IsString()
  webhookUrl: string;
  
  @IsString({ each: true })
  events: string[];
  
  @IsOptional()
  @IsString()
  secret?: string;
  
  @IsOptional()
  @IsBoolean()
  active?: boolean = true;
}

export class AnalyticsFilterDto {
  @IsOptional()
  @IsEnum(ExecutionStatus)
  status?: ExecutionStatus;
  
  @IsOptional()
  @IsString()
  trigger?: string;
  
  @IsOptional()
  @IsString()
  agentName?: string;
  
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
  @IsBoolean()
  useCache?: boolean = true;
}

// Re-export ExecutionStatus from entity for use in DTOs
export { ExecutionStatus } from '../entities/ai-agent-execution.entity';