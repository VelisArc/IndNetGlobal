import { ApiProperty } from '@nestjs/swagger';
import {
  PipelineType,
  PipelineStatus,
  DocumentStatus,
  ExtractionStatus,
} from '../entities';

export class PipelineResponseDto {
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

  @ApiProperty({ enum: PipelineType })
  pipeline_type: PipelineType;

  @ApiProperty({ enum: PipelineStatus })
  status: PipelineStatus;

  @ApiProperty()
  pipeline_config: any;

  @ApiProperty()
  extraction_rules: any;

  @ApiProperty({ type: 'array' })
  validation_rules: any[];

  @ApiProperty({ type: 'array' })
  routing_rules: any[];

  @ApiProperty()
  ai_model_config: any;

  @ApiProperty({ type: [String] })
  supported_formats: string[];

  @ApiProperty({ type: [String] })
  supported_languages: string[];

  @ApiProperty()
  max_file_size_mb: number;

  @ApiProperty()
  total_documents: number;

  @ApiProperty()
  completed_documents: number;

  @ApiProperty()
  failed_documents: number;

  @ApiProperty()
  pending_documents: number;

  @ApiProperty()
  avg_processing_time_ms: number;

  @ApiProperty()
  success_rate: number;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
