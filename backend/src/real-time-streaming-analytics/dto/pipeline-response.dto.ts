import { ApiProperty } from '@nestjs/swagger';
import {
  StreamSourceType,
  PipelineStatus,
  StreamProcessorType,
} from '../entities';

export class PipelineResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  pipeline_name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: StreamSourceType })
  stream_source_type: StreamSourceType;

  @ApiProperty({ enum: PipelineStatus })
  status: PipelineStatus;

  @ApiProperty()
  source_config: any;

  @ApiProperty({ type: 'array' })
  processors: any[];

  @ApiProperty()
  sink_config: any;

  @ApiProperty()
  window_config: any;

  @ApiProperty()
  scaling_config: any;

  @ApiProperty()
  fault_tolerance_config: any;

  @ApiProperty()
  max_parallelism: number;

  @ApiProperty()
  current_parallelism: number;

  @ApiProperty()
  total_events_processed: number;

  @ApiProperty()
  total_events_failed: number;

  @ApiProperty()
  events_per_second: number;

  @ApiProperty()
  avg_latency_ms: number;

  @ApiProperty()
  last_event_at: Date;

  @ApiProperty()
  started_at: Date;

  @ApiProperty()
  stopped_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
