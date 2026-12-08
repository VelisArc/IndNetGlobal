import { ApiProperty } from '@nestjs/swagger';
import { InsightType, InsightSeverity, InsightStatus } from '../entities';

export class InsightResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: InsightType })
  insight_type: InsightType;

  @ApiProperty({ enum: InsightSeverity })
  severity: InsightSeverity;

  @ApiProperty({ enum: InsightStatus })
  status: InsightStatus;

  @ApiProperty()
  source_module: string;

  @ApiProperty()
  source_entity_id: string;

  @ApiProperty()
  data_points: any;

  @ApiProperty()
  metrics: any;

  @ApiProperty({ type: 'array' })
  recommendations: any[];

  @ApiProperty()
  visual_config: any;

  @ApiProperty()
  confidence_score: number;

  @ApiProperty()
  dismissed_reason: string;

  @ApiProperty()
  dismissed_by_id: string;

  @ApiProperty()
  dismissed_at: Date;

  @ApiProperty()
  actioned_at: Date;

  @ApiProperty()
  actioned_by_id: string;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
