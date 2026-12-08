import { ApiProperty } from '@nestjs/swagger';
import {
  FinancialPlanType,
  FinancialPlanStatus,
  FinancialPlanFrequency,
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

  @ApiProperty({ enum: FinancialPlanType })
  plan_type: FinancialPlanType;

  @ApiProperty({ enum: FinancialPlanStatus })
  status: FinancialPlanStatus;

  @ApiProperty({ enum: FinancialPlanFrequency })
  frequency: FinancialPlanFrequency;

  @ApiProperty()
  period_start: Date;

  @ApiProperty()
  period_end: Date;

  @ApiProperty()
  total_budget: number;

  @ApiProperty()
  total_actual: number;

  @ApiProperty()
  total_variance: number;

  @ApiProperty({ type: 'array' })
  line_items: any[];

  @ApiProperty()
  assumptions: any;

  @ApiProperty()
  approvals: any;

  @ApiProperty()
  approved_by_id: string;

  @ApiProperty()
  approved_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
