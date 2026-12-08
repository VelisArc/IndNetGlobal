import { ApiProperty } from '@nestjs/swagger';
import {
  DatasetType,
  DatasetStatus,
  RefreshFrequency,
  DataQualityStatus,
} from '../entities';

export class DatasetResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  dataset_name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: DatasetType })
  dataset_type: DatasetType;

  @ApiProperty({ enum: DatasetStatus })
  status: DatasetStatus;

  @ApiProperty({ enum: RefreshFrequency })
  refresh_frequency: RefreshFrequency;

  @ApiProperty()
  source_config: any;

  @ApiProperty()
  schema_definition: any;

  @ApiProperty({ type: 'array' })
  columns: any[];

  @ApiProperty({ type: 'array' })
  metrics: any[];

  @ApiProperty({ type: 'array' })
  dimensions: any[];

  @ApiProperty()
  partitioning_config: any;

  @ApiProperty()
  storage_config: any;

  @ApiProperty({ type: [String] })
  tags: string[];

  @ApiProperty()
  owner_team: string;

  @ApiProperty()
  steward_team: string;

  @ApiProperty()
  data_source_url: string;

  @ApiProperty()
  row_count: number;

  @ApiProperty()
  size_mb: number;

  @ApiProperty({ enum: DataQualityStatus })
  data_quality_status: DataQualityStatus;

  @ApiProperty()
  data_quality_score: number;

  @ApiProperty()
  last_refreshed_at: Date;

  @ApiProperty()
  next_refresh_due: Date;

  @ApiProperty()
  total_queries: number;

  @ApiProperty()
  avg_query_time_ms: number;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
