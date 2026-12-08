import { ApiProperty } from '@nestjs/swagger';
import {
  DataGovernancePolicyType,
  DataGovernancePolicyStatus,
  PolicyEnforcementLevel,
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

  @ApiProperty({ enum: DataGovernancePolicyType })
  policy_type: DataGovernancePolicyType;

  @ApiProperty({ enum: DataGovernancePolicyStatus })
  status: DataGovernancePolicyStatus;

  @ApiProperty({ enum: PolicyEnforcementLevel })
  enforcement_level: PolicyEnforcementLevel;

  @ApiProperty()
  rules: any;

  @ApiProperty()
  conditions: any;

  @ApiProperty()
  actions: any;

  @ApiProperty({ type: [String] })
  applicable_domains: string[];

  @ApiProperty({ type: [String] })
  applicable_roles: string[];

  @ApiProperty({ type: 'array' })
  exemptions: any[];

  @ApiProperty()
  owner_team: string;

  @ApiProperty()
  reviewer_team: string;

  @ApiProperty()
  violation_count: number;

  @ApiProperty()
  waiver_count: number;

  @ApiProperty()
  last_reviewed_at: Date;

  @ApiProperty()
  next_review_due: Date;

  @ApiProperty()
  is_enabled: boolean;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
