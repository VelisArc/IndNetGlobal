import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
} from 'class-validator';
import {
  AnalysisStatus,
} from '../entities';

export class UpdateAnalysisDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  analysis_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: AnalysisStatus })
  @IsOptional()
  @IsEnum(AnalysisStatus)
  status?: AnalysisStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  event_log_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  case_attributes?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  activity_attributes?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  timestamp_attributes?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  discovery_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  process_model?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  conformance_results?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  bottlenecks?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  variants?: any[];
}
