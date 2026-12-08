import { ApiProperty } from '@nestjs/swagger';
import {
  ProcessType,
  ProcessStatus,
} from '../entities';

export class ProcessResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: ProcessType })
  process_type: ProcessType;

  @ApiProperty({ enum: ProcessStatus })
  status: ProcessStatus;

  @ApiProperty()
  process_definition: any;

  @ApiProperty({ type: 'array' })
  steps: any[];

  @ApiProperty()
  trigger_config: any;

  @ApiProperty()
  conditions: any;

  @ApiProperty()
  ai_config: any;

  @ApiProperty({ type: 'array' })
  integrations: any[];

  @ApiProperty()
  max_executions_per_day: number;

  @ApiProperty()
  timeout_seconds: number;

  @ApiProperty()
  retry_count: number;

  @ApiProperty()
  require_human_approval: boolean;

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
  last_executed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
