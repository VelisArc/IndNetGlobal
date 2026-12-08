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
  OrchestrationPlanType,
  OrchestrationPlanStatus,
} from '../entities';

export class CreatePlanDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: OrchestrationPlanType })
  @IsEnum(OrchestrationPlanType)
  plan_type: OrchestrationPlanType;

  @ApiPropertyOptional({ enum: OrchestrationPlanStatus })
  @IsOptional()
  @IsEnum(OrchestrationPlanStatus)
  status?: OrchestrationPlanStatus;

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

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  expected_cost_savings?: number;
}
