import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsDecimal,
  IsObject,
  IsArray,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  BillingPlanStatus,
  BillingInterval,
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

  @ApiPropertyOptional({ enum: BillingPlanStatus })
  @IsOptional()
  @IsEnum(BillingPlanStatus)
  status?: BillingPlanStatus;

  @ApiPropertyOptional({ enum: BillingInterval })
  @IsOptional()
  @IsEnum(BillingInterval)
  billing_interval?: BillingInterval;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  base_price?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  setup_fee?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  trial_price?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  trial_period_days?: number;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  tiers?: any[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  features?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  overage_rules?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  discount_rules?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  tax_config?: any[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supported_currencies?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  is_enabled?: boolean;
}
