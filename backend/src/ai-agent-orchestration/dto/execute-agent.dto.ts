import {
  IsString,
  IsOptional,
  IsObject,
  IsArray,
  ValidateNested,
  IsUUID,
  IsEnum,
  IsNumber,
  IsBoolean,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AiAgentExecutionTrigger } from '../entities/ai-agent-execution.entity';

export class ExecuteAgentInputDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MessageDto)
  messages: MessageDto[];

  @IsOptional()
  @IsObject()
  context?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FileDto)
  files?: FileDto[];
}

export class MessageDto {
  @IsEnum(['system', 'user', 'assistant', 'tool'])
  role: 'system' | 'user' | 'assistant' | 'tool';

  @IsString()
  content: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  toolCallId?: string;

  @IsOptional()
  @IsString()
  name?: string;
}

export class FileDto {
  @IsString()
  id: string;

  @IsString()
  name: string;

  @IsString()
  type: string;

  @IsString()
  url: string;
}

export class ExecuteAgentConfigurationDto {
  @IsOptional()
  @IsString()
  model?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(2)
  temperature?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(128000)
  maxTokens?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tools?: string[];

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  maxIterations?: number;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  @Max(3600000)
  timeoutMs?: number;
}

export class ExecuteAgentDto {
  @IsString()
  @IsUUID()
  agentId: string;

  @IsObject()
  @ValidateNested()
  @Type(() => ExecuteAgentInputDto)
  input: ExecuteAgentInputDto;

  @IsOptional()
  @IsEnum(AiAgentExecutionTrigger)
  trigger?: AiAgentExecutionTrigger;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ExecuteAgentConfigurationDto)
  configuration?: ExecuteAgentConfigurationDto;

  @IsOptional()
  @IsUUID()
  parentExecutionId?: string;

  @IsOptional()
  @IsUUID()
  correlationId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  stream?: boolean;

  @IsOptional()
  @IsBoolean()
  async?: boolean;
}

export class AgentExecutionQueryDto {
  @IsOptional()
  @IsUUID()
  agentId?: string;

  @IsOptional()
  @IsEnum(['pending', 'queued', 'running', 'waiting_for_input', 'waiting_for_tool', 'completed', 'failed', 'cancelled', 'timeout'])
  status?: string;

  @IsOptional()
  @IsUUID()
  triggeredById?: string;

  @IsOptional()
  @IsString()
  correlationId?: string;

  @IsOptional()
  @IsString()
  fromDate?: string;

  @IsOptional()
  @IsString()
  toDate?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsEnum(['ASC', 'DESC'])
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}