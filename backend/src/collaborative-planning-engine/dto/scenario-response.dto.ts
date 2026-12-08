import { ApiProperty } from '@nestjs/swagger';
import {
  PlanningScenarioType,
  PlanningScenarioStatus,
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

  @ApiProperty({ enum: PlanningScenarioType })
  scenario_type: PlanningScenarioType;

  @ApiProperty({ enum: PlanningScenarioStatus })
  status: PlanningScenarioStatus;

  @ApiProperty()
  period_start: Date;

  @ApiProperty()
  period_end: Date;

  @ApiProperty()
  assumptions: any;

  @ApiProperty()
  constraints: any;

  @ApiProperty()
  drivers: any;

  @ApiProperty({ type: 'array' })
  scenarios: any[];

  @ApiProperty({ type: 'array' })
  steps: any[];

  @ApiProperty()
  results: any;

  @ApiProperty()
  comparisons: any;

  @ApiProperty()
  total_steps: number;

  @ApiProperty()
  completed_steps: number;

  @ApiProperty({ type: 'array' })
  stakeholders: any[];

  @ApiProperty()
  approved_by_id: string;

  @ApiProperty()
  approved_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
