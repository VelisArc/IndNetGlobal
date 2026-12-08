import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { StreamSourceType, PipelineStatus } from '../entities';

export class ListPipelinesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: StreamSourceType })
  @IsOptional()
  @IsEnum(StreamSourceType)
  stream_source_type?: StreamSourceType;

  @ApiPropertyOptional({ enum: PipelineStatus })
  @IsOptional()
  @IsEnum(PipelineStatus)
  status?: PipelineStatus;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number;
}
