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
import { AiAgentType, AiAgentStatus, AiAgentCapability } from '../entities';

export class AgentConfigurationDto {
  @IsString()
  model: string;

  @IsNumber()
  @Min(0)
  @Max(2)
  temperature: number;

  @IsNumber()
  @Min(1)
  @Max(128000)
  maxTokens: number;

  @IsNumber()
  @Min(0)
  @Max(1)
  topP: number;

  @IsNumber()
  @Min(-2)
  @Max(2)
  frequencyPenalty: number;

  @IsNumber()
  @Min(-2)
  @Max(2)
  presencePenalty: number;

  @IsString()
  systemPrompt: string;

  @IsOptional()
  @IsEnum(['text', 'json', 'structured'])
  responseFormat?: 'text' | 'json' | 'structured';

  @IsOptional()
  @IsObject()
  structuredOutputSchema?: Record<string, unknown>;
}

export class CustomToolDto {
  @IsString()
  name: string;

  @IsString()
  description: string;

  @IsObject()
  parameters: Record<string, unknown>;

  @IsOptional()
  @IsString()
  endpoint?: string;

  @IsOptional()
  @IsObject()
  auth?: Record<string, unknown>;
}

export class AgentToolsDto {
  @IsArray()
  @IsString({ each: true })
  builtin: string[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CustomToolDto)
  custom: CustomToolDto[];

  @IsArray()
  @IsString({ each: true })
  mcpServers: string[];
}

export class AgentMemoryDto {
  @IsEnum(['buffer', 'summary', 'vector', 'hybrid'])
  type: 'buffer' | 'summary' | 'vector' | 'hybrid';

  @IsNumber()
  @Min(1000)
  @Max(1000000)
  maxTokens: number;

  @IsNumber()
  @Min(1)
  @Max(3650)
  retentionDays: number;

  @IsOptional()
  @IsString()
  vectorStore?: string;

  @IsOptional()
  @IsString()
  summaryPrompt?: string;
}

export class RateLimitDto {
  @IsNumber()
  @Min(1)
  requests: number;

  @IsNumber()
  @Min(1000)
  windowMs: number;
}

export class CostLimitDto {
  @IsNumber()
  @Min(0)
  daily: number;

  @IsNumber()
  @Min(0)
  monthly: number;

  @IsString()
  currency: string;
}

export class AgentGuardrailsDto {
  @IsBoolean()
  contentFilter: boolean;

  @IsBoolean()
  piiDetection: boolean;

  @IsNumber()
  @Min(0)
  @Max(1)
  toxicityThreshold: number;

  @IsArray()
  @IsString({ each: true })
  allowedTopics: string[];

  @IsArray()
  @IsString({ each: true })
  blockedTopics: string[];

  @IsObject()
  @ValidateNested()
  @Type(() => RateLimitDto)
  rateLimit: RateLimitDto;

  @IsObject()
  @ValidateNested()
  @Type(() => CostLimitDto)
  costLimit: CostLimitDto;
}

export class DataSourceDto {
  @IsString()
  type: string;

  @IsObject()
  config: Record<string, unknown>;
}

export class WebhookDto {
  @IsString()
  url: string;

  @IsArray()
  @IsString({ each: true })
  events: string[];

  @IsString()
  secret: string;
}

export class ScheduledTriggerDto {
  @IsString()
  cron: string;

  @IsString()
  timezone: string;

  @IsObject()
  payload: Record<string, unknown>;
}

export class AgentIntegrationsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DataSourceDto)
  dataSources: DataSourceDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WebhookDto)
  webhooks: WebhookDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScheduledTriggerDto)
  scheduledTriggers: ScheduledTriggerDto[];
}

export class SharePermissionDto {
  @IsUUID()
  userId: string;

  @IsEnum(['view', 'edit', 'admin'])
  permission: 'view' | 'edit' | 'admin';
}

export class TeamSharePermissionDto {
  @IsUUID()
  teamId: string;

  @IsEnum(['view', 'edit', 'admin'])
  permission: 'view' | 'edit' | 'admin';
}

export class AgentCollaborationDto {
  @IsBoolean()
  isPublic: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SharePermissionDto)
  sharedWith: SharePermissionDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TeamSharePermissionDto)
  sharedWithTeams: TeamSharePermissionDto[];

  @IsOptional()
  @IsUUID()
  templateId?: string;

  @IsOptional()
  @IsUUID()
  forkedFrom?: string;
}

export class CreateAgentDto {
  @IsString()
  @IsUUID()
  organizationId: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(AiAgentType)
  type?: AiAgentType;

  @IsOptional()
  @IsEnum(AiAgentStatus)
  status?: AiAgentStatus;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AgentConfigurationDto)
  configuration?: AgentConfigurationDto;

  @IsOptional()
  @IsArray()
  @IsEnum(AiAgentCapability, { each: true })
  capabilities?: AiAgentCapability[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AgentToolsDto)
  tools?: AgentToolsDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AgentMemoryDto)
  memory?: AgentMemoryDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AgentGuardrailsDto)
  guardrails?: AgentGuardrailsDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AgentIntegrationsDto)
  integrations?: AgentIntegrationsDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AgentCollaborationDto)
  collaboration?: AgentCollaborationDto;
}
