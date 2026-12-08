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
} from 'class-validator';
import { Type } from 'class-transformer';
import { SwarmType, SwarmStatus } from '../entities/swarm.entity';

export class CreateSwarmTemplateDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(SwarmType)
  swarmType: SwarmType;

  @IsOptional()
  @IsObject()
  topology?: {
    type: string;
    parameters?: Record<string, any>;
  };

  @IsOptional()
  @IsObject()
  configuration?: {
    maxAgents?: number;
    maxConcurrentTasks?: number;
    taskTimeoutMinutes?: number;
    communicationTimeoutMs?: number;
    consensusThreshold?: number;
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
    monitoring?: {
      metricsIntervalSeconds: number;
      healthCheckIntervalSeconds: number;
      alertThresholds?: {
        errorRate: number;
        avgTaskDurationMs: number;
        agentUtilization: number;
      };
    };
  };

  @IsOptional()
  @IsObject()
  objectives?: {
    primary: string;
    secondary?: string[];
    successCriteria: Record<string, any>;
    constraints?: Record<string, any>;
    kpis?: Record<string, any>;
  };

  @IsOptional()
  @IsObject()
  globalContext?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AgentTemplateDto)
  agentTemplates?: AgentTemplateDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaskTemplateDto)
  taskTemplates?: TaskTemplateDto[];

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class AgentTemplateDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  capabilities?: Record<string, any>;

  @IsOptional()
  @IsObject()
  llmConfiguration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  reasoningConfiguration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  memoryConfiguration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  position?: {
    x: number;
    y: number;
    z: number;
    clusterId: string;
    layer: number;
  };

  @IsOptional()
  @IsObject()
  resourceProfile?: Record<string, any>;
}

export class TaskTemplateDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  taskType?: string;

  @IsOptional()
  @IsObject()
  input?: Record<string, any>;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dependencies?: string[];
}

export class UpdateSwarmTemplateDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(SwarmType)
  swarmType?: SwarmType;

  @IsOptional()
  @IsObject()
  topology?: Record<string, any>;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  objectives?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class SwarmTemplateResponseDto {
  id: string;
  name: string;
  description: string | null;
  swarmType: SwarmType;
  status: SwarmStatus;
  topology: Record<string, any>;
  configuration: Record<string, any>;
  objectives: Record<string, any>;
  globalContext: Record<string, any>;
  agentTemplates: AgentTemplateResponseDto[];
  taskTemplates: TaskTemplateResponseDto[];
  version: number;
  isPublic: boolean;
  tags: string[];
  metadata: Record<string, any>;
  organizationId: string;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

export class AgentTemplateResponseDto {
  id: string;
  templateId: string;
  name: string;
  description: string;
  capabilities: Record<string, any>;
  llmConfiguration: Record<string, any>;
  reasoningConfiguration: Record<string, any>;
  memoryConfiguration: Record<string, any>;
  position: Record<string, any>;
  resourceProfile: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export class TaskTemplateResponseDto {
  id: string;
  templateId: string;
  name: string;
  description: string;
  taskType: string;
  input: Record<string, any>;
  configuration: Record<string, any>;
  dependencies: string[];
  createdAt: Date;
  updatedAt: Date;
}

export class SwarmTemplateQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(SwarmType)
  swarmType?: SwarmType;

  @IsOptional()
  @IsEnum(SwarmStatus)
  status?: SwarmStatus;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  limit?: number = 20;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  offset?: number = 0;

  @IsOptional()
  @IsString()
  sortBy?: 'createdAt' | 'updatedAt' | 'name' | 'usageCount';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}