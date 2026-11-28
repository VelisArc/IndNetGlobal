import { Allow, IsString, IsOptional, IsEnum, IsNumber, IsUUID, IsBoolean, IsArray, IsObject, ValidateNested, IsDate, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { PricingRuleType, PricingRuleScope, PricingOperator } from '../entities/pricing-rule.entity';

export class CreatePricingRuleDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(PricingRuleType)
  type: PricingRuleType;

  @IsOptional()
  @IsEnum(PricingRuleScope)
  scope?: PricingRuleScope;

  @IsOptional()
  @IsString()
  scopeValue?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  priority?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isStackable?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  maxApplications?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PricingConditionDto)
  conditions: PricingConditionDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PricingActionDto)
  actions: PricingActionDto[];

  @IsDate()
  @Type(() => Date)
  validFrom: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  validUntil?: Date;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableDays?: string[];

  @IsOptional()
  @IsObject()
  applicableHours?: { start: string; end: string; timezone: string };

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  customerSegments?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  productCategories?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  productIds?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  excludedProductIds?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0.001)
  minimumQuantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0.001)
  maximumQuantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minimumOrderValue?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  maximumDiscountPercentage?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maximumDiscountAmount?: number;

  @IsOptional()
  @IsBoolean()
  requiresApproval?: boolean;

  @IsOptional()
  @IsUUID()
  approvalWorkflowId?: string;
}

export class PricingConditionDto {
  @IsString()
  field: string;

  @IsEnum(PricingOperator)
  operator: PricingOperator;

  @Allow()
  value: any;

  @IsOptional()
  @IsEnum(['AND', 'OR'])
  logicalOperator?: 'AND' | 'OR';
}

export class PricingActionDto {
  @IsEnum(['percentage_discount', 'fixed_discount', 'set_price', 'markup', 'margin', 'free_quantity'])
  type: 'percentage_discount' | 'fixed_discount' | 'set_price' | 'markup' | 'margin' | 'free_quantity';

  @IsNumber()
  value: number;

  @IsOptional()
  @IsString()
  targetField?: string;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;
}

export class UpdatePricingRuleDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(PricingRuleType)
  type?: PricingRuleType;

  @IsOptional()
  @IsEnum(PricingRuleScope)
  scope?: PricingRuleScope;

  @IsOptional()
  @IsString()
  scopeValue?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  priority?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isStackable?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  maxApplications?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PricingConditionDto)
  conditions?: PricingConditionDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PricingActionDto)
  actions?: PricingActionDto[];

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  validFrom?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  validUntil?: Date;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableDays?: string[];

  @IsOptional()
  @IsObject()
  applicableHours?: { start: string; end: string; timezone: string };

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  customerSegments?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  productCategories?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  productIds?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  excludedProductIds?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0.001)
  minimumQuantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0.001)
  maximumQuantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minimumOrderValue?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  maximumDiscountPercentage?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maximumDiscountAmount?: number;

  @IsOptional()
  @IsBoolean()
  requiresApproval?: boolean;

  @IsOptional()
  @IsUUID()
  approvalWorkflowId?: string;
}
