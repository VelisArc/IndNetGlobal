import {
  ApiProperty,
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
  BillingPlanType,
  BillingPlanStatus,
  BillingInterval,
} from '../entities';

export class CreatePlanDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: BillingPlanType })
  @IsEnum(BillingPlanType)
  plan_type: BillingPlanType;

  @ApiPropertyOptional({ enum: BillingPlanStatus })
  @IsOptional()
  @IsEnum(BillingPlanStatus)
  status?: BillingPlanStatus;

  @ApiProperty({ enum: BillingInterval })
  @IsEnum(BillingInterval)
  billing_interval: BillingInterval;

  @ApiProperty()
  @IsDecimal()
  @Type(() => Number)
  base_price: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  setup_fee?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  trial_price?: number;

  @ApiPropertyOptional({ default: 0 })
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
