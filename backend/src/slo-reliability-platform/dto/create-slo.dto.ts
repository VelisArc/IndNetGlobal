import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { ErrorBudgetPolicy, SLOStatus, SLOType } from '../entities';

export class CreateSLODto {
  @ApiProperty()
  @IsString()
  slo_name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: SLOType })
  @IsEnum(SLOType)
  slo_type: SLOType;

  @ApiPropertyOptional({ enum: SLOStatus })
  @IsOptional()
  @IsEnum(SLOStatus)
  status?: SLOStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  service_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  service_version?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  slo_definition?: Record<string, any>;

  @ApiPropertyOptional({ default: 99.9 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1000000)
  target_value?: number;

  @ApiPropertyOptional({ default: '%' })
  @IsOptional()
  @IsString()
  target_unit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  measurement_window?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  error_budget_policy?: Record<string, any>;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  indicators?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  alerts?: any[];

  @ApiPropertyOptional({ enum: ErrorBudgetPolicy })
  @IsOptional()
  @IsEnum(ErrorBudgetPolicy)
  error_budget_policy_type?: ErrorBudgetPolicy;

  @ApiPropertyOptional({ default: 0.1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  error_budget_percent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owner_team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  stakeholder_team?: string;
}
