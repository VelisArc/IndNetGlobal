import { ApiProperty } from '@nestjs/swagger';
import {
  ApiLifecycleStage,
  ApiLifecyclePolicyStatus,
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

  @ApiProperty()
  api_id: string;

  @ApiProperty()
  api_version: string;

  @ApiProperty({ enum: ApiLifecycleStage })
  stage: ApiLifecycleStage;

  @ApiProperty({ enum: ApiLifecyclePolicyStatus })
  status: ApiLifecyclePolicyStatus;

  @ApiProperty()
  deprecation_date: string;

  @ApiProperty()
  sunset_date: string;

  @ApiProperty({ type: [String] })
  versions: string[];

  @ApiProperty()
  migration_guide: any;

  @ApiProperty()
  notification_config: any;

  @ApiProperty()
  compliance_rules: any;

  @ApiProperty()
  consumer_count: number;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
