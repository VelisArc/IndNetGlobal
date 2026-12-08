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
  PipelineType,
  PipelineStatus,
} from '../entities';

export class CreatePipelineDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: PipelineType })
  @IsEnum(PipelineType)
  pipeline_type: PipelineType;

  @ApiPropertyOptional({ enum: PipelineStatus })
  @IsOptional()
  @IsEnum(PipelineStatus)
  status?: PipelineStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  pipeline_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  extraction_rules?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  validation_rules?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  routing_rules?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  ai_model_config?: any;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supported_formats?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supported_languages?: string[];

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  @Type(() => Number)
  max_file_size_mb?: number;
}
