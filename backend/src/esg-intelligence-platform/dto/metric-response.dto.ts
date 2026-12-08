import { ApiProperty } from '@nestjs/swagger';
import {
  ESGPillar,
  ESGMetricCategory,
  ESGMetricStatus,
  ESGDataSource,
} from '../entities';

export class MetricResponseDto {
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

  @ApiProperty({ enum: ESGPillar })
  pillar: ESGPillar;

  @ApiProperty({ enum: ESGMetricCategory })
  category: ESGMetricCategory;

  @ApiProperty({ enum: ESGMetricStatus })
  status: ESGMetricStatus;

  @ApiProperty({ enum: ESGDataSource })
  data_source: ESGDataSource;

  @ApiProperty()
  unit_of_measure: string;

  @ApiProperty()
  current_value: number;

  @ApiProperty()
  target_value: number;

  @ApiProperty()
  baseline_value: number;

  @ApiProperty()
  measurement_date: Date;

  @ApiProperty()
  target_date: Date;

  @ApiProperty()
  calculation_methodology: any;

  @ApiProperty({ type: 'array' })
  data_points: any[];

  @ApiProperty({ type: 'array' })
  thresholds: any[];

  @ApiProperty()
  reporting_frameworks: any;

  @ApiProperty({ type: [String] })
  tags: string[];

  @ApiProperty({ type: [String] })
  owners: string[];

  @ApiProperty()
  update_frequency_days: number;

  @ApiProperty()
  data_quality_score: number;

  @ApiProperty()
  last_updated_by: string;

  @ApiProperty()
  last_updated_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
