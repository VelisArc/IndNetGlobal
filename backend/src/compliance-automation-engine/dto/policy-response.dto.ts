import { ApiProperty } from '@nestjs/swagger';
import {
  ComplianceFramework,
  CompliancePolicyStatus,
} from '../entities';

export class PolicyResponseDto {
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

  @ApiProperty({ enum: ComplianceFramework })
  framework: ComplianceFramework;

  @ApiProperty({ enum: CompliancePolicyStatus })
  status: CompliancePolicyStatus;

  @ApiProperty({ type: 'array' })
  controls: any[];

  @ApiProperty()
  evidence_requirements: any;

  @ApiProperty()
  remediation_steps: any;

  @ApiProperty()
  automation_config: any;

  @ApiProperty()
  owner_team: string;

  @ApiProperty()
  reviewer_team: string;

  @ApiProperty()
  control_count: number;

  @ApiProperty()
  compliant_count: number;

  @ApiProperty()
  non_compliant_count: number;

  @ApiProperty()
  partial_count: number;

  @ApiProperty()
  compliance_score: number;

  @ApiProperty()
  last_assessed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
