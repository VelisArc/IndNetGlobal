import { ApiProperty } from '@nestjs/swagger';
import {
  PrivacyTechnique,
  PrivacyPolicyStatus,
  DataClassification,
  ComplianceFramework,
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

  @ApiProperty({ enum: PrivacyTechnique })
  privacy_technique: PrivacyTechnique;

  @ApiProperty({ enum: PrivacyPolicyStatus })
  status: PrivacyPolicyStatus;

  @ApiProperty({ enum: DataClassification })
  data_classification: DataClassification;

  @ApiProperty({ enum: ComplianceFramework, isArray: true })
  compliance_frameworks: ComplianceFramework[];

  @ApiProperty()
  technique_config: any;

  @ApiProperty()
  parameters: any;

  @ApiProperty()
  data_attributes: any;

  @ApiProperty({ type: [String] })
  protected_fields: string[];

  @ApiProperty({ type: [String] })
  exempt_fields: string[];

  @ApiProperty()
  privacy_budget: number;

  @ApiProperty()
  epsilon: number;

  @ApiProperty()
  delta: number;

  @ApiProperty()
  k_value: number;

  @ApiProperty()
  owner_team: string;

  @ApiProperty()
  reviewer_team: string;

  @ApiProperty()
  is_enabled: boolean;

  @ApiProperty()
  application_count: number;

  @ApiProperty()
  utility_score: number;

  @ApiProperty()
  privacy_score: number;

  @ApiProperty()
  last_applied_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
