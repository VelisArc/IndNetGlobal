import { ApiProperty } from '@nestjs/swagger';
import {
  SafetyPolicyType,
  SafetyPolicyStatus,
  SafetyViolationAction,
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

  @ApiProperty({ enum: SafetyPolicyType })
  policy_type: SafetyPolicyType;

  @ApiProperty({ enum: SafetyPolicyStatus })
  status: SafetyPolicyStatus;

  @ApiProperty()
  rules: any;

  @ApiProperty({ type: [String] })
  allowed_patterns: string[];

  @ApiProperty({ type: [String] })
  blocked_patterns: string[];

  @ApiProperty({ enum: SafetyViolationAction })
  default_action: SafetyViolationAction;

  @ApiProperty()
  action_config: any;

  @ApiProperty()
  is_enabled: boolean;

  @ApiProperty()
  violation_count: number;

  @ApiProperty()
  blocked_count: number;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
