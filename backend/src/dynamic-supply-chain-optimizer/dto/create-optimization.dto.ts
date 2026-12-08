import {
  ApiProperty,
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
  OptimizationType,
  OptimizationStatus,
  OptimizationObjective,
} from '../entities';

export class CreateOptimizationDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: OptimizationType })
  @IsEnum(OptimizationType)
  optimization_type: OptimizationType;

  @ApiPropertyOptional({ enum: OptimizationStatus })
  @IsOptional()
  @IsEnum(OptimizationStatus)
  status?: OptimizationStatus;

  @ApiPropertyOptional({ enum: OptimizationObjective })
  @IsOptional()
  @IsEnum(OptimizationObjective)
  objective?: OptimizationObjective;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  period_start: Date;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  period_end: Date;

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
  parameters?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  constraints?: any;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  expected_cost_savings?: number;
}
