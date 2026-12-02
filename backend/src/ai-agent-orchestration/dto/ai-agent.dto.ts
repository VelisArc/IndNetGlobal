import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsNumber,
  IsBoolean,
  IsUUID,
  ValidateNested,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AiAgentType, AiAgentStatus, AiAgentCapability } from '../entities';
import { AiAgentExecutionStatus } from '../entities/ai-agent-execution.entity';
import { AiAgentWorkflowStatus } from '../entities/ai-agent-workflow.entity';
import { AiAgentWorkflowExecutionStatus } from '../entities/ai-agent-workflow-execution.entity';
import { AiAgentMemoryType } from '../entities/ai-agent-memory.entity';
import { AiAgentToolType } from '../entities/ai-agent-tool.entity';
import { AiAgentConversationStatus } from '../entities/ai-agent-conversation.entity';
import { AiAgentMessageRole } from '../entities/ai-agent-message.entity';

export class CreateAgentDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: AiAgentType })
  @IsEnum(AiAgentType)
  type: AiAgentType;

  @ApiPropertyOptional({ type: [String], enum: AiAgentCapability })
  @IsOptional()
  @IsArray()
  @IsEnum(AiAgentCapability, { each: true })
  capabilities?: AiAgentCapability[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  systemPrompt?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  modelConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  tools?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  memoryConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  guardrails?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateAgentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: AiAgentStatus })
  @IsOptional()
  @IsEnum(AiAgentStatus)
  status?: AiAgentStatus;

  @ApiPropertyOptional({ type: [String], enum: AiAgentCapability })
  @IsOptional()
  @IsArray()
  @IsEnum(AiAgentCapability, { each: true })
  capabilities?: AiAgentCapability[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  systemPrompt?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  modelConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  tools?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  memoryConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  guardrails?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ExecuteAgentDto {
  @ApiProperty()
  @IsObject()
  input: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  conversationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  workflowId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  overrideConfig?: Record<string, any>;
}

export class CreateWorkflowDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsObject()
  definition: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  triggers?: Record<string, any>;
}

export class UpdateWorkflowDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: AiAgentWorkflowStatus })
  @IsOptional()
  @IsEnum(AiAgentWorkflowStatus)
  status?: AiAgentWorkflowStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  definition?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  triggers?: Record<string, any>;
}

export class ExecuteWorkflowDto {
  @ApiProperty()
  @IsObject()
  input: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;
}

export class CreateMemoryDto {
  @ApiProperty({ enum: AiAgentMemoryType })
  @IsEnum(AiAgentMemoryType)
  type: AiAgentMemoryType;

  @ApiProperty()
  @IsObject()
  content: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  embedding?: number[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  importance?: number;

  @ApiPropertyOptional()
  @IsOptional()
  expiresAt?: Date;
}

export class CreateToolDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: AiAgentToolType })
  @IsEnum(AiAgentToolType)
  type: AiAgentToolType;

  @ApiProperty()
  @IsObject()
  schema: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;
}

export class CreateConversationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;
}

export class SendMessageDto {
  @ApiProperty()
  @IsString()
  content: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateTemplateDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  category: string;

  @ApiProperty({ enum: AiAgentType })
  @IsEnum(AiAgentType)
  agentType: AiAgentType;

  @ApiProperty()
  @IsObject()
  configuration: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateToolDto)
  defaultTools?: CreateToolDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  defaultMemoryConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  defaultGuardrails?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class AgentQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: AiAgentType })
  @IsOptional()
  @IsEnum(AiAgentType)
  type?: AiAgentType;

  @ApiPropertyOptional({ enum: AiAgentStatus })
  @IsOptional()
  @IsEnum(AiAgentStatus)
  status?: AiAgentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  organizationId?: string;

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
  @IsEnum(['ASC', 'DESC'])
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class ExecutionQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  conversationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  workflowId?: string;

  @ApiPropertyOptional({ enum: AiAgentExecutionStatus })
  @IsOptional()
  @IsEnum(AiAgentExecutionStatus)
  status?: AiAgentExecutionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  organizationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  startDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  endDate?: Date;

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
}

export class AnalyticsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  organizationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  startDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  endDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['day', 'week', 'month'])
  granularity?: 'day' | 'week' | 'month' = 'day';
}

export class AgentResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ enum: AiAgentType })
  type: AiAgentType;

  @ApiProperty({ enum: AiAgentStatus })
  status: AiAgentStatus;

  @ApiProperty()
  organizationId: string;

  @ApiPropertyOptional()
  createdById?: string;

  @ApiProperty({ type: [String], enum: AiAgentCapability })
  capabilities: AiAgentCapability[];

  @ApiPropertyOptional()
  configuration?: Record<string, any>;

  @ApiPropertyOptional()
  systemPrompt?: Record<string, any>;

  @ApiPropertyOptional()
  modelConfig?: Record<string, any>;

  @ApiPropertyOptional()
  tools?: Record<string, any>;

  @ApiPropertyOptional()
  memoryConfig?: Record<string, any>;

  @ApiPropertyOptional()
  guardrails?: Record<string, any>;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiProperty()
  version: number;

  @ApiProperty()
  executionCount: number;

  @ApiProperty()
  successCount: number;

  @ApiProperty()
  errorCount: number;

  @ApiProperty()
  averageExecutionTimeMs: number;

  @ApiProperty()
  totalCostUsd: number;

  @ApiPropertyOptional()
  lastExecutedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ExecutionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  agentId: string;

  @ApiProperty()
  organizationId: string;

  @ApiPropertyOptional()
  conversationId?: string;

  @ApiPropertyOptional()
  workflowId?: string;

  @ApiProperty({ enum: AiAgentExecutionStatus })
  status: AiAgentExecutionStatus;

  @ApiPropertyOptional()
  input?: Record<string, any>;

  @ApiPropertyOptional()
  output?: Record<string, any>;

  @ApiPropertyOptional()
  intermediateSteps?: Record<string, any>[];

  @ApiPropertyOptional()
  toolCalls?: Record<string, any>[];

  @ApiPropertyOptional()
  error?: Record<string, any>;

  @ApiProperty()
  executionTimeMs: number;

  @ApiProperty()
  costUsd: number;

  @ApiPropertyOptional()
  tokenUsage?: Record<string, any>;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiPropertyOptional()
  startedAt?: Date;

  @ApiPropertyOptional()
  completedAt?: Date;

  @ApiProperty()
  createdAt: Date;
}

export class WorkflowResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  agentId: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ enum: AiAgentWorkflowStatus })
  status: AiAgentWorkflowStatus;

  @ApiProperty()
  definition: Record<string, any>;

  @ApiPropertyOptional()
  variables?: Record<string, any>;

  @ApiPropertyOptional()
  triggers?: Record<string, any>;

  @ApiProperty()
  version: number;

  @ApiProperty()
  executionCount: number;

  @ApiProperty()
  successCount: number;

  @ApiPropertyOptional()
  lastExecutedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ConversationResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiPropertyOptional()
  agentId?: string;

  @ApiProperty()
  userId: string;

  @ApiPropertyOptional()
  title?: string;

  @ApiProperty({ enum: AiAgentConversationStatus })
  status: AiAgentConversationStatus;

  @ApiPropertyOptional()
  context?: Record<string, any>;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiProperty()
  messageCount: number;

  @ApiProperty()
  totalTokens: number;

  @ApiProperty()
  totalCostUsd: number;

  @ApiPropertyOptional()
  lastMessageAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class MessageResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  conversationId: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty({ enum: AiAgentMessageRole })
  role: AiAgentMessageRole;

  @ApiProperty()
  content: string;

  @ApiPropertyOptional()
  toolCalls?: Record<string, any>[];

  @ApiPropertyOptional()
  toolResults?: Record<string, any>[];

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiPropertyOptional()
  tokenCount?: number;

  @ApiProperty()
  costUsd: number;

  @ApiProperty()
  createdAt: Date;
}

export class AnalyticsResponseDto {
  @ApiProperty()
  agentId: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  date: Date;

  @ApiProperty()
  executionCount: number;

  @ApiProperty()
  successCount: number;

  @ApiProperty()
  errorCount: number;

  @ApiProperty()
  averageExecutionTimeMs: number;

  @ApiProperty()
  totalCostUsd: number;

  @ApiProperty()
  totalTokens: number;

  @ApiProperty()
  uniqueUsers: number;

  @ApiProperty()
  uniqueConversations: number;

  @ApiPropertyOptional()
  errorBreakdown?: Record<string, number>;

  @ApiPropertyOptional()
  capabilityUsage?: Record<string, number>;
}

export class PaginatedResponseDto<T> {
  @ApiProperty()
  data: T[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}