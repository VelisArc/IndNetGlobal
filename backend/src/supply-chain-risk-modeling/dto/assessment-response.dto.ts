import { ApiProperty } from '@nestjs/swagger';
import {
  RiskType,
  RiskLevel,
  AssessmentStatus,
  RiskTrend,
} from '../entities';

export class AssessmentResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  assessment_name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: RiskType })
  risk_type: RiskType;

  @ApiProperty({ enum: RiskLevel })
  risk_level: RiskLevel;

  @ApiProperty({ enum: AssessmentStatus })
  status: AssessmentStatus;

  @ApiProperty()
  entity_name: string;

  @ApiProperty()
  entity_type: string;

  @ApiProperty()
  entity_location: string;

  @ApiProperty()
  risk_factors: any;

  @ApiProperty()
  risk_metrics: any;

  @ApiProperty({ type: 'array' })
  risk_indicators: any[];

  @ApiProperty()
  mitigation_strategies: any;

  @ApiProperty({ type: 'array' })
  action_items: any[];

  @ApiProperty()
  probability_score: number;

  @ApiProperty()
  impact_score: number;

  @ApiProperty()
  overall_risk_score: number;

  @ApiProperty({ enum: RiskTrend })
  risk_trend: RiskTrend;

  @ApiProperty()
  owner_team: string;

  @ApiProperty()
  reviewer_team: string;

  @ApiProperty({ type: [String] })
  dependencies: string[];

  @ApiProperty()
  assessed_at: Date;

  @ApiProperty()
  next_review_due: Date;

  @ApiProperty()
  review_frequency_days: number;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
