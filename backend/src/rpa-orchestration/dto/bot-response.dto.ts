import { ApiProperty } from '@nestjs/swagger';
import {
  BotType,
  BotStatus,
  BotTrigger,
} from '../entities';

export class BotResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  bot_name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: BotType })
  bot_type: BotType;

  @ApiProperty({ enum: BotStatus })
  status: BotStatus;

  @ApiProperty({ enum: BotTrigger })
  trigger: BotTrigger;

  @ApiProperty()
  automation_config: any;

  @ApiProperty()
  trigger_config: any;

  @ApiProperty({ type: 'array' })
  steps: any[];

  @ApiProperty()
  error_handling_config: any;

  @ApiProperty()
  notifications_config: any;

  @ApiProperty({ type: [String] })
  required_applications: string[];

  @ApiProperty({ type: 'array' })
  credentials: any[];

  @ApiProperty()
  max_retries: number;

  @ApiProperty()
  timeout_seconds: number;

  @ApiProperty()
  is_enabled: boolean;

  @ApiProperty()
  total_executions: number;

  @ApiProperty()
  successful_executions: number;

  @ApiProperty()
  failed_executions: number;

  @ApiProperty()
  success_rate: number;

  @ApiProperty()
  avg_execution_time_ms: number;

  @ApiProperty()
  last_execution_time_ms: number;

  @ApiProperty()
  last_executed_at: Date;

  @ApiProperty()
  next_scheduled_run: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
