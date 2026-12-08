import { ApiProperty } from '@nestjs/swagger';
import {
  AgentModality,
  AgentSessionStatus,
  AgentCapability,
} from '../entities';

export class SessionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  user_id: string;

  @ApiProperty()
  session_name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: AgentModality })
  agent_modality: AgentModality;

  @ApiProperty({ enum: AgentSessionStatus })
  status: AgentSessionStatus;

  @ApiProperty({ enum: AgentModality, isArray: true })
  supported_modalities: AgentModality[];

  @ApiProperty({ enum: AgentCapability, isArray: true })
  capabilities: AgentCapability[];

  @ApiProperty()
  model_config: any;

  @ApiProperty({ type: 'array' })
  system_prompts: any[];

  @ApiProperty({ type: 'array' })
  tools: any[];

  @ApiProperty()
  total_messages: number;

  @ApiProperty()
  total_tool_calls: number;

  @ApiProperty()
  token_count: number;

  @ApiProperty()
  cost_cents: number;

  @ApiProperty()
  last_message_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
