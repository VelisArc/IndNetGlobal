import {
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
  PipelineStatus,
} from '../entities';

export class UpdatePipelineDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pipeline_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: PipelineStatus })
  @IsOptional()
  @IsEnum(PipelineStatus)
  status?: PipelineStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  source_config?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  processors?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  sink_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  window_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  scaling_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  fault_tolerance_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  @Type(() => Number)
  max_parallelism?: number;
}
