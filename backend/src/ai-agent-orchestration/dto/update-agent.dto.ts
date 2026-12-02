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
import { AgentConfigurationDto, AgentToolsDto, AgentMemoryDto, AgentGuardrailsDto, AgentIntegrationsDto, AgentCollaborationDto } from './create-agent.dto';

export class UpdateAgentDto {
  @IsOptional()
  @IsString()
  name?: string;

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

  @IsOptional()
  @IsObject()
  versioning?: {
    action: 'create_version' | 'rollback' | 'activate';
    version?: string;
    changelog?: string;
  };
}