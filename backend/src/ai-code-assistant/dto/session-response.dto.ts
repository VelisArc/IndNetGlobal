import { ApiProperty } from '@nestjs/swagger';
import {
  CodeAssistantTask,
  CodeAssistantStatus,
  CodeAssistantLanguage,
} from '../entities';

export class SessionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  user_id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: CodeAssistantTask })
  task_type: CodeAssistantTask;

  @ApiProperty({ enum: CodeAssistantLanguage })
  language: CodeAssistantLanguage;

  @ApiProperty({ enum: CodeAssistantStatus })
  status: CodeAssistantStatus;

  @ApiProperty()
  prompt: string;

  @ApiProperty()
  context_code: string;

  @ApiProperty()
  generated_code: string;

  @ApiProperty()
  explanation: string;

  @ApiProperty({ type: 'array' })
  suggestions: any[];

  @ApiProperty()
  metadata: any;

  @ApiProperty()
  token_count: number;

  @ApiProperty()
  cost_cents: number;

  @ApiProperty()
  completed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
