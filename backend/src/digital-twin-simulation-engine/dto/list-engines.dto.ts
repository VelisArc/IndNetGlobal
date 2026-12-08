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
import { SimulationEngineType, SimulationEngineStatus } from '../entities';

export class ListEnginesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: SimulationEngineType })
  @IsOptional()
  @IsEnum(SimulationEngineType)
  engine_type?: SimulationEngineType;

  @ApiPropertyOptional({ enum: SimulationEngineStatus })
  @IsOptional()
  @IsEnum(SimulationEngineStatus)
  status?: SimulationEngineStatus;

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
