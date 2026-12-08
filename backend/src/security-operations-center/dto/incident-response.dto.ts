import { ApiProperty } from '@nestjs/swagger';
import {
  IncidentSeverity,
  IncidentStatus,
  IncidentType,
} from '../entities';

export class IncidentResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  incident_title: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: IncidentType })
  incident_type: IncidentType;

  @ApiProperty({ enum: IncidentSeverity })
  severity: IncidentSeverity;

  @ApiProperty({ enum: IncidentStatus })
  status: IncidentStatus;

  @ApiProperty()
  source: string;

  @ApiProperty()
  source_ip: string;

  @ApiProperty()
  destination_ip: string;

  @ApiProperty()
  affected_assets: string;

  @ApiProperty()
  indicators_of_compromise: any;

  @ApiProperty()
  attack_vector: any;

  @ApiProperty({ type: 'array' })
  response_actions: any[];

  @ApiProperty({ type: 'array' })
  evidence: any[];

  @ApiProperty()
  assigned_to: string;

  @ApiProperty()
  assigned_team: string;

  @ApiProperty()
  risk_score: number;

  @ApiProperty()
  impact_scope: number;

  @ApiProperty()
  root_cause: string;

  @ApiProperty()
  resolution_summary: string;

  @ApiProperty()
  detected_at: Date;

  @ApiProperty()
  resolved_at: Date;

  @ApiProperty()
  closed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
