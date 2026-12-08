import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  ValidateNested,
  IsUUID,
  IsNumber,
  Min,
  Max,
  IsBoolean,
  IsDate,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ExecutionStatus, ExecutionPhase } from '../entities/swarm-execution.entity';

export class CreateSwarmExecutionDto {
  @IsUUID()
  swarmId: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsObject()
  input: Record<string, any>;

  @IsOptional()
  @IsObject()
  configuration?: {
    timeoutMinutes?: number;
    maxConcurrentTasks?: number;
    retryPolicy?: {
      maxRetries: number;
      backoffMultiplier: number;
      initialDelayMs: number;
    };
    resourceLimits?: {
      maxTokensPerAgent: number;
      maxMemoryMB: number;
      maxCpuPercent: number;
    };
  };

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaskSpecificationDto)
  tasks?: TaskSpecificationDto[];

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}

export class TaskSpecificationDto {
  @IsString()
  taskId: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsObject()
  input: Record<string, any>;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dependencies?: string[];
}

export class UpdateSwarmExecutionDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  input?: Record<string, any>;

  @IsOptional()
  @IsEnum(ExecutionStatus)
  status?: ExecutionStatus;

  @IsOptional()
  @IsEnum(ExecutionPhase)
  currentPhase?: ExecutionPhase;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;
}

export class SwarmExecutionResponseDto {
  id: string;
  name: string;
  description: string | null;
  swarmId: string;
  organizationId: string;
  input: Record<string, any>;
  output: Record<string, any> | null;
  intermediateResults: any;
  status: ExecutionStatus;
  currentPhase: string;
  currentStep: number;
  totalSteps: number;
  completedSteps: number;
  failedSteps: number;
  startedAt: Date | null;
  completedAt: Date | null;
  pausedAt: Date | null;
  triggeredBy: string;
  createdBy: string;
  error: string | null;
  errorDetails: any;
  metrics: any;
  trace: any;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  totalCost: number;
  totalTokensUsed: number;
  averageDurationMs: number;
  createdAt: Date;
  updatedAt: Date;
}

export class SwarmExecutionQueryDto {
  @IsOptional()
  @IsUUID()
  swarmId?: string;

  @IsOptional()
  @IsEnum(ExecutionStatus)
  status?: ExecutionStatus;

  @IsOptional()
  @IsEnum(ExecutionPhase)
  phase?: ExecutionPhase;

  @IsOptional()
  @IsString()
  triggeredBy?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  limit?: number = 50;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  offset?: number = 0;

  @IsOptional()
  @IsString()
  sortBy?: 'createdAt' | 'startedAt' | 'completedAt' | 'totalSteps' | 'failedSteps';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}