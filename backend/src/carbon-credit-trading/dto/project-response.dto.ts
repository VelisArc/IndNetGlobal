import { ApiProperty } from '@nestjs/swagger';
import {
  CarbonProjectType,
  CarbonProjectStatus,
  CarbonStandard,
} from '../entities';

export class ProjectResponseDto {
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

  @ApiProperty({ enum: CarbonProjectType })
  project_type: CarbonProjectType;

  @ApiProperty({ enum: CarbonProjectStatus })
  status: CarbonProjectStatus;

  @ApiProperty({ enum: CarbonStandard })
  carbon_standard: CarbonStandard;

  @ApiProperty()
  project_location: string;

  @ApiProperty()
  country: string;

  @ApiProperty()
  start_date: Date;

  @ApiProperty()
  end_date: Date;

  @ApiProperty()
  estimated_annual_reduction: number;

  @ApiProperty()
  total_credits_issued: number;

  @ApiProperty()
  total_credits_retired: number;

  @ApiProperty()
  total_credits_available: number;

  @ApiProperty()
  methodology: any;

  @ApiProperty()
  baseline_scenario: any;

  @ApiProperty({ type: 'array' })
  verification_reports: any[];

  @ApiProperty({ type: 'array' })
  monitoring_reports: any[];

  @ApiProperty()
  registry_id: string;

  @ApiProperty()
  stakeholders: any;

  @ApiProperty()
  risk_assessment: any;

  @ApiProperty()
  price_per_credit_usd: number;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
