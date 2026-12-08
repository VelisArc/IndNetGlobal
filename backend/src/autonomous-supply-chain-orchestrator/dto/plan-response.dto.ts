import { ApiProperty } from '@nestjs/swagger';
import {
  OrchestrationPlanType,
  OrchestrationPlanStatus,
} from '../entities';

export class PlanResponseDto {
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

  @ApiProperty({ enum: OrchestrationPlanType })
  plan_type: OrchestrationPlanType;

  @ApiProperty({ enum: OrchestrationPlanStatus })
  status: OrchestrationPlanStatus;

  @ApiProperty()
  period_start: Date;

  @ApiProperty()
  period_end: Date;

  @ApiProperty()
  demand_forecast: any;

  @ApiProperty()
  supply_constraints: any;

  @ApiProperty()
  inventory_levels: any;

  @ApiProperty()
  production_capacity: any;

  @ApiProperty({ type: 'array' })
  distribution_routes: any[];

  @ApiProperty({ type: 'array' })
  actions: any[];

  @ApiProperty()
  optimization_objectives: any;

  @ApiProperty()
  constraints: any;

  @ApiProperty()
  total_actions: number;

  @ApiProperty()
  completed_actions: number;

  @ApiProperty()
  expected_cost_savings: number;

  @ApiProperty()
  actual_cost_savings: number;

  @ApiProperty()
  started_at: Date;

  @ApiProperty()
  completed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
