import { ApiProperty } from '@nestjs/swagger';
import {
  SimulationEngineType,
  SimulationEngineStatus,
  ExecutionMode,
} from '../entities';

export class EngineResponseDto {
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

  @ApiProperty({ enum: SimulationEngineType })
  engine_type: SimulationEngineType;

  @ApiProperty({ enum: SimulationEngineStatus })
  status: SimulationEngineStatus;

  @ApiProperty({ enum: ExecutionMode })
  execution_mode: ExecutionMode;

  @ApiProperty()
  engine_config: any;

  @ApiProperty()
  resource_requirements: any;

  @ApiProperty()
  scaling_config: any;

  @ApiProperty({ type: [String] })
  supported_model_types: string[];

  @ApiProperty({ type: 'array' })
  integrations: any[];

  @ApiProperty()
  max_concurrent_simulations: number;

  @ApiProperty()
  active_simulations: number;

  @ApiProperty()
  total_simulations_run: number;

  @ApiProperty()
  successful_simulations: number;

  @ApiProperty()
  failed_simulations: number;

  @ApiProperty()
  avg_execution_time_ms: number;

  @ApiProperty()
  success_rate: number;

  @ApiProperty()
  last_health_check: Date;

  @ApiProperty()
  health_status: string;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
