import { ApiProperty } from '@nestjs/swagger';
import {
  AssetType,
  AssetStatus,
  HealthStatus,
} from '../entities';

export class AssetResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  asset_name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: AssetType })
  asset_type: AssetType;

  @ApiProperty({ enum: AssetStatus })
  status: AssetStatus;

  @ApiProperty()
  serial_number: string;

  @ApiProperty()
  model_number: string;

  @ApiProperty()
  manufacturer: string;

  @ApiProperty()
  installation_date: Date;

  @ApiProperty()
  location: string;

  @ApiProperty()
  department: string;

  @ApiProperty({ enum: HealthStatus })
  health_status: HealthStatus;

  @ApiProperty()
  health_score: number;

  @ApiProperty()
  specifications: any;

  @ApiProperty({ type: 'array' })
  sensors: any[];

  @ApiProperty()
  maintenance_history: any;

  @ApiProperty()
  total_maintenance_events: number;

  @ApiProperty()
  total_downtime_hours: number;

  @ApiProperty()
  total_maintenance_cost: number;

  @ApiProperty()
  last_maintenance_at: Date;

  @ApiProperty()
  next_maintenance_due: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
