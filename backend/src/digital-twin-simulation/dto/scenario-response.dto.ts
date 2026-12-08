import { ApiProperty } from '@nestjs/swagger';
import {
  SimulationType,
  SimulationStatus,
} from '../entities';

export class ScenarioResponseDto {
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

  @ApiProperty({ enum: SimulationType })
  simulation_type: SimulationType;

  @ApiProperty({ enum: SimulationStatus })
  status: SimulationStatus;

  @ApiProperty()
  model_definition: any;

  @ApiProperty()
  input_parameters: any;

  @ApiProperty()
  constraints: any;

  @ApiProperty({ type: 'array' })
  variables: any[];

  @ApiProperty()
  output_schema: any;

  @ApiProperty()
  iterations: number;

  @ApiProperty()
  timeout_ms: number;

  @ApiProperty({ type: [String] })
  tags: string[];

  @ApiProperty()
  results: any;

  @ApiProperty()
  confidence_level: number;

  @ApiProperty()
  error_message: string;

  @ApiProperty()
  execution_count: number;

  @ApiProperty()
  success_count: number;

  @ApiProperty()
  failure_count: number;

  @ApiProperty()
  last_executed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
