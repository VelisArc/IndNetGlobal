import { ApiProperty } from '@nestjs/swagger';
import {
  PolicyType,
  PolicyStatus,
  Decision,
  TrustLevel,
} from '../entities';

export class PolicyResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  policy_name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: PolicyType })
  policy_type: PolicyType;

  @ApiProperty({ enum: PolicyStatus })
  status: PolicyStatus;

  @ApiProperty()
  policy_conditions: any;

  @ApiProperty({ enum: Decision })
  default_decision: Decision;

  @ApiProperty({ type: 'array' })
  allowed_identities: any[];

  @ApiProperty({ type: 'array' })
  denied_identities: any[];

  @ApiProperty({ type: 'array' })
  allowed_devices: any[];

  @ApiProperty({ type: 'array' })
  denied_devices: any[];

  @ApiProperty({ type: 'array' })
  allowed_networks: any[];

  @ApiProperty({ type: 'array' })
  denied_networks: any[];

  @ApiProperty({ type: 'array' })
  allowed_applications: any[];

  @ApiProperty({ type: 'array' })
  denied_applications: any[];

  @ApiProperty({ type: 'array' })
  allowed_data_categories: any[];

  @ApiProperty({ type: 'array' })
  denied_data_categories: any[];

  @ApiProperty()
  session_config: any;

  @ApiProperty()
  risk_config: any;

  @ApiProperty({ type: 'array' })
  exceptions: any[];

  @ApiProperty()
  priority: number;

  @ApiProperty()
  evaluation_count: number;

  @ApiProperty()
  allow_count: number;

  @ApiProperty()
  deny_count: number;

  @ApiProperty()
  challenge_count: number;

  @ApiProperty()
  last_evaluated_at: Date;

  @ApiProperty()
  is_enabled: boolean;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
