import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsNumber,
  Min,
  Max,
  MinLength,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SLOStatus, ErrorBudgetPolicy } from '../entities';

export class UpdateSLODto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  slo_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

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

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1000000)
  target_value?: number;

  @ApiPropertyOptional()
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

  @ApiPropertyOptional()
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
