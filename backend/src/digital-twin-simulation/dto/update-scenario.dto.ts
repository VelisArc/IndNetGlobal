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
  SimulationStatus,
} from '../entities';

export class UpdateScenarioDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: SimulationStatus })
  @IsOptional()
  @IsEnum(SimulationStatus)
  status?: SimulationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  model_definition?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  input_parameters?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  constraints?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  variables?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  output_schema?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000000)
  @Type(() => Number)
  iterations?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1000)
  @Type(() => Number)
  timeout_ms?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}
