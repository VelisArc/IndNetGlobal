import { ApiProperty } from '@nestjs/swagger';
import {
  ReconciliationType,
  ReconciliationStatus,
} from '../entities';

export class RunResponseDto {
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

  @ApiProperty({ enum: ReconciliationType })
  reconciliation_type: ReconciliationType;

  @ApiProperty({ enum: ReconciliationStatus })
  status: ReconciliationStatus;

  @ApiProperty()
  period_start: Date;

  @ApiProperty()
  period_end: Date;

  @ApiProperty()
  source_system_a: string;

  @ApiProperty()
  source_system_b: string;

  @ApiProperty()
  match_rules: any;

  @ApiProperty()
  tolerance_config: any;

  @ApiProperty()
  total_records_a: number;

  @ApiProperty()
  total_records_b: number;

  @ApiProperty()
  matched_records: number;

  @ApiProperty()
  unmatched_records: number;

  @ApiProperty()
  partial_matches: number;

  @ApiProperty()
  total_amount_a: number;

  @ApiProperty()
  total_amount_b: number;

  @ApiProperty()
  matched_amount: number;

  @ApiProperty()
  unmatched_amount: number;

  @ApiProperty()
  duration_ms: number;

  @ApiProperty()
  started_at: Date;

  @ApiProperty()
  completed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
