import { ApiProperty } from '@nestjs/swagger';
import {
  ProcessDiscoveryAlgorithm,
  AnalysisStatus,
} from '../entities';

export class AnalysisResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  analysis_name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: ProcessDiscoveryAlgorithm })
  discovery_algorithm: ProcessDiscoveryAlgorithm;

  @ApiProperty({ enum: AnalysisStatus })
  status: AnalysisStatus;

  @ApiProperty()
  event_log_config: any;

  @ApiProperty()
  case_attributes: any;

  @ApiProperty({ type: 'array' })
  activity_attributes: any[];

  @ApiProperty({ type: 'array' })
  timestamp_attributes: any[];

  @ApiProperty()
  discovery_config: any;

  @ApiProperty()
  process_model: any;

  @ApiProperty()
  conformance_results: any;

  @ApiProperty({ type: 'array' })
  bottlenecks: any[];

  @ApiProperty({ type: 'array' })
  variants: any[];

  @ApiProperty()
  total_cases: number;

  @ApiProperty()
  total_events: number;

  @ApiProperty()
  total_activities: number;

  @ApiProperty()
  total_variants: number;

  @ApiProperty()
  average_case_duration: number;

  @ApiProperty()
  conformance_score: number;

  @ApiProperty()
  total_duration_ms: number;

  @ApiProperty()
  analysis_completed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
