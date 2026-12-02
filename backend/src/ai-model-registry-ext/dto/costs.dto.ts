import {
  IsString,
  IsUUID,
  IsEnum,
  IsNumber,
  IsOptional,
  IsObject,
  ValidateNested,
  IsDate,
} from 'class-validator';
import { Type } from 'class-transformer';

import { CostType } from '../entities/model-costs.entity';

export class CreateModelCostDto {
  @IsUUID()
  model_id: string;

  @IsEnum(CostType)
  cost_type: CostType;

  @IsNumber()
  amount_usd: number;

  @IsOptional()
  @IsNumber()
  quantity?: number;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  resource_id?: string;

  @IsOptional()
  @IsString()
  resource_type?: string;

  @IsDate()
  @Type(() => Date)
  period_start: Date;

  @IsDate()
  @Type(() => Date)
  period_end: Date;

  @IsOptional()
  @IsObject()
  cost_breakdown?: {
    compute: number;
    storage: number;
    networking: number;
    api_calls: number;
    data_processing: number;
    overhead: number;
  };

  @IsOptional()
  @IsString()
  billing_provider?: string;

  @IsOptional()
  @IsString()
  invoice_id?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateModelCostDto {
  @IsOptional()
  @IsNumber()
  amount_usd?: number;

  @IsOptional()
  @IsObject()
  cost_breakdown?: {
    compute: number;
    storage: number;
    networking: number;
    api_calls: number;
    data_processing: number;
    overhead: number;
  };

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateCostOptimizationRecommendationDto {
  @IsUUID()
  model_id: string;

  @IsString()
  recommendation_type: string;

  @IsString()
  category: string;

  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsNumber()
  potential_savings_usd: number;

  @IsNumber()
  current_cost_usd: number;

  @IsObject()
  recommendation: {
    action: string;
    current_config: Record<string, any>;
    recommended_config: Record<string, any>;
    implementation_steps: string[];
    estimated_impact: {
      cost_savings: number;
      performance_impact: number;
      implementation_effort: 'low' | 'medium' | 'high';
    };
    expected_roi_days: number;
  };

  @IsOptional()
  @IsObject()
  constraints?: Record<string, any>;

  @IsOptional()
  @IsArray()
  affected_cost_types?: CostType[];
}

import { IsArray } from 'class-validator';

export class CostOptimizationFilterDto {
  @IsOptional()
  @IsArray()
  @IsEnum(CostType, { each: true })
  cost_types?: CostType[];

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  from?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  to?: Date;

  @IsOptional()
  @IsNumber()
  min_savings?: number;

  @IsOptional()
  @IsString()
  status?: string;
}

export class CostReportQueryDto {
  @IsOptional()
  @IsArray()
  @IsEnum(CostType, { each: true })
  cost_types?: CostType[];

  @IsOptional()
  @IsUUID()
  model_id?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  from?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  to?: Date;
}

export class ModelPricingTierDto {
  @IsOptional()
  @IsString()
  tier_name?: string;

  @IsString()
  pricing_model: string;

  @IsObject()
  pricing_config: {
    base_price_usd: number;
    per_token_price_usd: number;
    per_inference_usd: number;
    tiered_pricing: Array<{
      threshold: number;
      price: number;
    }>;
    subscription_tier?: string;
    resource_limits: {
      max_concurrent_inferences: number;
      max_tokens_per_minute: number;
      max_memory_gb: number;
    };
  };

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effective_from?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effective_to?: Date;

  @IsOptional()
  @IsBoolean()
  is_default?: boolean;
}

import { IsBoolean } from 'class-validator';