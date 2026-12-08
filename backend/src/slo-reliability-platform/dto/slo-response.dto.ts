import { ApiProperty } from '@nestjs/swagger';
import {
  SLOType,
  SLOStatus,
  ErrorBudgetPolicy,
  ComplianceStatus,
} from '../entities';

export class SLOResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string | null;

  @ApiProperty()
  slo_name: string;

  @ApiProperty()
  description: string | null;

  @ApiProperty({ enum: SLOType })
  slo_type: SLOType;

  @ApiProperty({ enum: SLOStatus })
  status: SLOStatus;

  @ApiProperty()
  service_name: string | null;

  @ApiProperty()
  service_version: string | null;

  @ApiProperty()
  slo_definition: Record<string, any>;

  @ApiProperty()
  target_value: number;

  @ApiProperty()
  target_unit: string;

  @ApiProperty()
  measurement_window: Record<string, any>;

  @ApiProperty()
  error_budget_policy: Record<string, any>;

  @ApiProperty({ type: 'array' })
  indicators: any[];

  @ApiProperty({ type: 'array' })
  alerts: any[];

  @ApiProperty({ enum: ErrorBudgetPolicy })
  error_budget_policy_type: ErrorBudgetPolicy;

  @ApiProperty()
  error_budget_percent: number;

  @ApiProperty()
  error_budget_remaining_percent: number;

  @ApiProperty({ required: false })
  error_budget_consumed_percent?: number;

  @ApiProperty({ required: false })
  burn_rate?: number;

  @ApiProperty()
  current_value: number;

  @ApiProperty()
  compliance_score: number;

  @ApiProperty({ enum: ComplianceStatus })
  compliance_status: ComplianceStatus;

  @ApiProperty()
  total_measurements: number;

  @ApiProperty()
  compliant_measurements: number;

  @ApiProperty()
  non_compliant_measurements: number;

  @ApiProperty({ required: false })
  breach_count?: number;

  @ApiProperty({ required: false })
  last_measurement_at: Date | null;

  @ApiProperty({ required: false })
  last_evaluated_at?: Date | null;

  @ApiProperty()
  owner_team: string | null;

  @ApiProperty()
  stakeholder_team: string | null;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
