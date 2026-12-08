import { ApiProperty } from '@nestjs/swagger';
import {
  DigitalTwinType,
  DigitalTwinStatus,
  TwinConnectionStatus,
} from '../entities';

export class TwinResponseDto {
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

  @ApiProperty({ enum: DigitalTwinType })
  twin_type: DigitalTwinType;

  @ApiProperty({ enum: DigitalTwinStatus })
  status: DigitalTwinStatus;

  @ApiProperty()
  model_schema: any;

  @ApiProperty()
  properties: any;

  @ApiProperty()
  real_time_state: any;

  @ApiProperty({ type: 'array' })
  telemetry_channels: any[];

  @ApiProperty()
  simulation_config: any;

  @ApiProperty({ type: 'array' })
  alerts: any[];

  @ApiProperty()
  physical_entity_id: string;

  @ApiProperty()
  physical_entity_type: string;

  @ApiProperty({ enum: TwinConnectionStatus })
  connection_status: TwinConnectionStatus;

  @ApiProperty()
  last_heartbeat: Date;

  @ApiProperty()
  health_score: number;

  @ApiProperty()
  simulation_count: number;

  @ApiProperty()
  alert_count: number;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
