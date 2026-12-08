import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsArray,
  ValidateNested,
  IsUUID,
  Min,
  Max,
  IsObject,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  SwarmTaskStatus,
  SwarmTaskPriorityEnum,
  SwarmTaskTypeEnum,
} from '../entities/swarm-task.entity';

export class CreateSwarmTaskDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(SwarmTaskTypeEnum)
  taskType?: SwarmTaskTypeEnum;

  @IsOptional()
  @IsEnum(SwarmTaskPriorityEnum)
  priority?: SwarmTaskPriorityEnum;

  @IsOptional()
  @IsObject()
  input?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dependencies?: string[];

  @IsOptional()
  @IsObject()
  configuration?: {
    timeoutMinutes?: number;
    maxRetries?: number;
    retryDelayMs?: number;
    requiresConsensus?: boolean;
    consensusThreshold?: number;
    requiredCapabilities?: string[];
    requiredTools?: string[];
    parallelizable?: boolean;
    checkpointEnabled?: boolean;
    checkpointIntervalMs?: number;
    streamingEnabled?: boolean;
    streamingChunkSize?: number;
  };

  @IsOptional()
  @IsObject()
  executionContext?: {
    globalInput?: Record<string, any>;
    sharedMemory?: Record<string, any>;
    agentStates?: Record<string, any>;
    variables?: Record<string, any>;
    secrets?: string[];
  };

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SubTaskDto)
  subTasks?: SubTaskDto[];
}

export class SubTaskDto {
  @IsUUID()
  taskId: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsObject()
  input?: Record<string, any>;
}

export class UpdateSwarmTaskDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(SwarmTaskStatus)
  status?: SwarmTaskStatus;

  @IsOptional()
  @IsEnum(SwarmTaskPriorityEnum)
  priority?: SwarmTaskPriorityEnum;

  @IsOptional()
  @IsObject()
  input?: Record<string, any>;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;
}

export class SwarmTaskResponseDto {
  id: string;
  name: string;
  description: string;
  taskType: SwarmTaskTypeEnum;
  status: SwarmTaskStatus;
  priority: SwarmTaskPriorityEnum;
  input: Record<string, any>;
  output: Record<string, any>;
  result: {
    success: boolean;
    data: Record<string, any>;
    error: {
      code: string;
      message: string;
      stack: string;
      retryable: boolean;
    } | null;
    tokensUsed: number;
    costUsd: number;
    durationMs: number;
    qualityScore: number;
    metadata: Record<string, any>;
  };
  metrics: {
    queuedAt: Date;
    assignedAt: Date | null;
    startedAt: Date | null;
    completedAt: Date | null;
    durationMs: number;
    waitTimeMs: number;
    executionTimeMs: number;
    tokensUsed: number;
    costUsd: number;
    memoryPeakMB: number;
    cpuPeakPercent: number;
    networkInBytes: number;
    networkOutBytes: number;
    retryCount: number;
    checkpointCount: number;
  };
  assignedAgentId: string | null;
  createdAt: Date;
  updatedAt: Date;
}