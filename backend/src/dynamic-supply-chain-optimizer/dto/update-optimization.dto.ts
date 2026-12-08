import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsDate,
  IsObject,
  IsArray,
  IsDecimal,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  OptimizationStatus,
  OptimizationObjective,
} from '../entities';

export class UpdateOptimizationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: OptimizationStatus })
  @IsOptional()
  @IsEnum(OptimizationStatus)
  status?: OptimizationStatus;

  @ApiPropertyOptional({ enum: OptimizationObjective })
  @IsOptional()
  @IsEnum(OptimizationObjective)
  objective?: OptimizationObjective;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  period_start?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  period_end?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  network_model?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  demand_forecast?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  supply_constraints?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  inventory_levels?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  transportation_routes?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  facilities?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  results?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  recommendations?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  expected_cost_savings?: number;
}
