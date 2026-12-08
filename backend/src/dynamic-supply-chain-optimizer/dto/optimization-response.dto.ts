import { ApiProperty } from '@nestjs/swagger';
import {
  OptimizationType,
  OptimizationStatus,
  OptimizationObjective,
} from '../entities';

export class OptimizationResponseDto {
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

  @ApiProperty({ enum: OptimizationType })
  optimization_type: OptimizationType;

  @ApiProperty({ enum: OptimizationStatus })
  status: OptimizationStatus;

  @ApiProperty({ enum: OptimizationObjective })
  objective: OptimizationObjective;

  @ApiProperty()
  period_start: Date;

  @ApiProperty()
  period_end: Date;

  @ApiProperty()
  network_model: any;

  @ApiProperty()
  demand_forecast: any;

  @ApiProperty()
  supply_constraints: any;

  @ApiProperty()
  inventory_levels: any;

  @ApiProperty({ type: 'array' })
  transportation_routes: any[];

  @ApiProperty({ type: 'array' })
  facilities: any[];

  @ApiProperty()
  parameters: any;

  @ApiProperty()
  constraints: any;

  @ApiProperty()
  results: any;

  @ApiProperty({ type: 'array' })
  recommendations: any[];

  @ApiProperty()
  expected_cost_savings: number;

  @ApiProperty()
  actual_cost_savings: number;

  @ApiProperty()
  duration_ms: number;

  @ApiProperty()
  started_at: Date;

  @ApiProperty()
  completed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
