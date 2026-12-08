import { ApiProperty } from '@nestjs/swagger';
import {
  AutomationPolicyType,
  AutomationPolicyStatus,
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

  @ApiProperty({ enum: AutomationPolicyType })
  policy_type: AutomationPolicyType;

  @ApiProperty({ enum: AutomationPolicyStatus })
  status: AutomationPolicyStatus;

  @ApiProperty()
  trigger_conditions: any;

  @ApiProperty()
  actions: any;

  @ApiProperty()
  parameters: any;

  @ApiProperty()
  approval_config: any;

  @ApiProperty()
  max_retries: number;

  @ApiProperty()
  timeout_seconds: number;

  @ApiProperty()
  require_approval: boolean;

  @ApiProperty()
  is_enabled: boolean;

  @ApiProperty()
  execution_count: number;

  @ApiProperty()
  success_count: number;

  @ApiProperty()
  failure_count: number;

  @ApiProperty()
  last_executed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
