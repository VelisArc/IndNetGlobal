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
  OrchestrationPlanStatus,
} from '../entities';

export class UpdatePlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: OrchestrationPlanStatus })
  @IsOptional()
  @IsEnum(OrchestrationPlanStatus)
  status?: OrchestrationPlanStatus;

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
  demand_forecast?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  supply_constraints?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  inventory_levels?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  production_capacity?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  distribution_routes?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  actions?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  optimization_objectives?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  constraints?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  expected_cost_savings?: number;
}
