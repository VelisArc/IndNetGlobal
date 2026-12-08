import { ApiProperty } from '@nestjs/swagger';
import {
  QueryType,
  QueryStatus,
  DataSourceType,
} from '../entities';

export class QueryResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  user_id: string;

  @ApiProperty()
  natural_language_query: string;

  @ApiProperty()
  generated_sql: string;

  @ApiProperty({ enum: QueryType })
  query_type: QueryType;

  @ApiProperty({ enum: QueryStatus })
  status: QueryStatus;

  @ApiProperty({ enum: DataSourceType, isArray: true })
  data_sources: DataSourceType[];

  @ApiProperty()
  schema_context: any;

  @ApiProperty()
  query_parameters: any;

  @ApiProperty()
  results: any;

  @ApiProperty({ type: 'array' })
  columns: any[];

  @ApiProperty()
  row_count: number;

  @ApiProperty()
  execution_time_ms: number;

  @ApiProperty()
  error_message: string;

  @ApiProperty()
  confidence_score: number;

  @ApiProperty({ type: 'array' })
  suggested_visualizations: any[];

  @ApiProperty()
  is_favorite: boolean;

  @ApiProperty()
  tags: string;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
