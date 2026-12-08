import { ApiProperty } from '@nestjs/swagger';
import {
  DataSourceType,
  ConnectionStatus,
  DataSourceStatus,
  AuthType,
} from '../entities';

export class DataSourceResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  source_name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: DataSourceType })
  source_type: DataSourceType;

  @ApiProperty({ enum: DataSourceStatus })
  status: DataSourceStatus;

  @ApiProperty({ enum: ConnectionStatus })
  connection_status: ConnectionStatus;

  @ApiProperty()
  connection_config: any;

  @ApiProperty({ enum: AuthType })
  auth_type: AuthType;

  @ApiProperty()
  auth_config: any;

  @ApiProperty()
  schema_info: any;

  @ApiProperty({ type: 'array' })
  tables: any[];

  @ApiProperty({ type: 'array' })
  views: any[];

  @ApiProperty()
  sync_config: any;

  @ApiProperty({ type: [String] })
  tags: string[];

  @ApiProperty()
  owner_team: string;

  @ApiProperty()
  steward_team: string;

  @ApiProperty()
  endpoint_url: string;

  @ApiProperty()
  total_records: number;

  @ApiProperty()
  size_mb: number;

  @ApiProperty()
  last_connected_at: Date;

  @ApiProperty()
  last_synced_at: Date;

  @ApiProperty()
  next_sync_due: Date;

  @ApiProperty()
  sync_frequency_minutes: number;

  @ApiProperty()
  total_syncs: number;

  @ApiProperty()
  failed_syncs: number;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
