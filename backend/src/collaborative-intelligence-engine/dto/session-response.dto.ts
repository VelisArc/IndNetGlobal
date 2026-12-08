import { ApiProperty } from '@nestjs/swagger';
import {
  CollaborationSessionType,
  CollaborationSessionStatus,
} from '../entities';

export class SessionResponseDto {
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

  @ApiProperty({ enum: CollaborationSessionType })
  session_type: CollaborationSessionType;

  @ApiProperty({ enum: CollaborationSessionStatus })
  status: CollaborationSessionStatus;

  @ApiProperty({ type: [String] })
  participants: string[];

  @ApiProperty({ type: [String] })
  moderators: string[];

  @ApiProperty({ type: [String] })
  observers: string[];

  @ApiProperty()
  agenda: any;

  @ApiProperty()
  collaboration_rules: any;

  @ApiProperty()
  ai_assistance_config: any;

  @ApiProperty()
  total_contributions: number;

  @ApiProperty()
  total_ideas: number;

  @ApiProperty()
  total_decisions: number;

  @ApiProperty()
  outcome_summary: any;

  @ApiProperty()
  outcome_status: string;

  @ApiProperty()
  started_at: Date;

  @ApiProperty()
  completed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
