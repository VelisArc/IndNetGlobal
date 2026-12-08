import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
} from 'class-validator';
import {
  AgentModality,
  AgentSessionStatus,
  AgentCapability,
} from '../entities';

export class CreateSessionDto {
  @ApiProperty()
  @IsString()
  session_name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: AgentModality })
  @IsEnum(AgentModality)
  agent_modality: AgentModality;

  @ApiPropertyOptional({ enum: AgentSessionStatus })
  @IsOptional()
  @IsEnum(AgentSessionStatus)
  status?: AgentSessionStatus;

  @ApiPropertyOptional({ enum: AgentModality, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(AgentModality, { each: true })
  supported_modalities?: AgentModality[];

  @ApiPropertyOptional({ enum: AgentCapability, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(AgentCapability, { each: true })
  capabilities?: AgentCapability[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  model_config?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  system_prompts?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  tools?: any[];
}
