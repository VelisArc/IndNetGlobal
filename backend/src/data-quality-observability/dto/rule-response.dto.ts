import { ApiProperty } from '@nestjs/swagger';
import {
  DataQualityDimension,
  DataQualityRuleStatus,
} from '../entities';

export class RuleResponseDto {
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

  @ApiProperty({ enum: DataQualityDimension })
  dimension: DataQualityDimension;

  @ApiProperty({ enum: DataQualityRuleStatus })
  status: DataQualityRuleStatus;

  @ApiProperty()
  target_dataset: string;

  @ApiProperty()
  target_column: string;

  @ApiProperty()
  rule_definition: any;

  @ApiProperty()
  threshold_config: any;

  @ApiProperty()
  schedule_config: any;

  @ApiProperty({ type: [String] })
  notification_channels: string[];

  @ApiProperty()
  execution_count: number;

  @ApiProperty()
  pass_count: number;

  @ApiProperty()
  fail_count: number;

  @ApiProperty()
  error_count: number;

  @ApiProperty()
  pass_rate: number;

  @ApiProperty()
  last_score: number;

  @ApiProperty()
  last_executed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
