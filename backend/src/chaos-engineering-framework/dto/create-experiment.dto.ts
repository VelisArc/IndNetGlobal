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
  IsBoolean,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ChaosExperimentType,
  ChaosExperimentStatus,
  ChaosExperimentSeverity,
} from '../entities';

export class CreateExperimentDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ChaosExperimentType })
  @IsEnum(ChaosExperimentType)
  experiment_type: ChaosExperimentType;

  @ApiPropertyOptional({ enum: ChaosExperimentStatus })
  @IsOptional()
  @IsEnum(ChaosExperimentStatus)
  status?: ChaosExperimentStatus;

  @ApiPropertyOptional({ enum: ChaosExperimentSeverity })
  @IsOptional()
  @IsEnum(ChaosExperimentSeverity)
  severity?: ChaosExperimentSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  target_service?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  target_environment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  hypotheses?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  blast_radius?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rollback_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  monitoring_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  auto_rollback?: boolean;

  @ApiPropertyOptional({ default: 60 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  @Type(() => Number)
  max_duration_minutes?: number;
}
