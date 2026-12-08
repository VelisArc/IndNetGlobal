import { ApiProperty } from '@nestjs/swagger';
import {
  ChaosExperimentType,
  ChaosExperimentStatus,
  ChaosExperimentSeverity,
} from '../entities';

export class ExperimentResponseDto {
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

  @ApiProperty({ enum: ChaosExperimentType })
  experiment_type: ChaosExperimentType;

  @ApiProperty({ enum: ChaosExperimentStatus })
  status: ChaosExperimentStatus;

  @ApiProperty({ enum: ChaosExperimentSeverity })
  severity: ChaosExperimentSeverity;

  @ApiProperty()
  target_service: string;

  @ApiProperty()
  target_environment: string;

  @ApiProperty()
  parameters: any;

  @ApiProperty()
  hypotheses: any;

  @ApiProperty({ type: 'array' })
  blast_radius: any[];

  @ApiProperty()
  rollback_config: any;

  @ApiProperty()
  monitoring_config: any;

  @ApiProperty()
  auto_rollback: boolean;

  @ApiProperty()
  max_duration_minutes: number;

  @ApiProperty()
  affected_instances: number;

  @ApiProperty()
  results: any;

  @ApiProperty()
  passed: boolean;

  @ApiProperty()
  started_at: Date;

  @ApiProperty()
  completed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
