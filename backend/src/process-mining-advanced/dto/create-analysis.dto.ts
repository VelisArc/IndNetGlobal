import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ProcessDiscoveryAlgorithm,
  AnalysisStatus,
} from '../entities';

export class CreateAnalysisDto {
  @ApiProperty()
  @IsString()
  analysis_name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ProcessDiscoveryAlgorithm })
  @IsEnum(ProcessDiscoveryAlgorithm)
  discovery_algorithm: ProcessDiscoveryAlgorithm;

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
}
