import {
  IsArray,
  IsBoolean,
  IsDate,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const CONFIG_STATUS = ['draft', 'active', 'archived'];
const RULE_TYPES = ['compatibility', 'requirement', 'exclusion', 'substitution'];
const PRICING_RULE_TYPES = [
  'volume_discount',
  'segment_discount',
  'contract_discount',
  'promotional',
  'tiered',
  'surcharge',
];
const QUOTE_STATUS = ['draft', 'submitted', 'under_review', 'approved', 'rejected', 'expired'];
const APPROVAL_STATUS = ['pending', 'approved', 'rejected'];

/* ------------------------------------------------------------- products */

export class CreateProductConfigurationDto {
  @IsString()
  @IsUUID('4', { message: 'code is required' })
  code!: string;

  @IsString()
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  product_type?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  base_price?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsIn(CONFIG_STATUS)
  @IsOptional()
  status?: string;

  @IsArray()
  @IsOptional()
  tags?: string[];

  @IsOptional()
  attributes?: Record<string, unknown>;
}

export class UpdateProductConfigurationDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  product_type?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  base_price?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsIn(CONFIG_STATUS)
  @IsOptional()
  status?: string;
}

/* ------------------------------------------------------------- options */

export class CreateConfigurationOptionDto {
  @IsUUID()
  product_id!: string;

  @IsString()
  group_code!: string;

  @IsString()
  group_name!: string;

  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @IsOptional()
  price_adjustment?: number;

  @IsInt()
  @IsOptional()
  sort_order?: number;

  @IsBoolean()
  @IsOptional()
  is_default?: boolean;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsArray()
  @IsOptional()
  tags?: string[];
}

export class UpdateConfigurationOptionDto {
  @IsString()
  @IsOptional()
  group_code?: string;

  @IsString()
  @IsOptional()
  group_name?: string;

  @IsString()
  @IsOptional()
  code?: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @IsOptional()
  price_adjustment?: number;

  @IsInt()
  @IsOptional()
  sort_order?: number;

  @IsBoolean()
  @IsOptional()
  is_default?: boolean;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;
}

/* ------------------------------------------------------------- rules */

export class CreateConfigurationRuleDto {
  @IsUUID()
  product_id!: string;

  @IsIn(RULE_TYPES)
  @IsOptional()
  rule_type?: string;

  @IsString()
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsOptional()
  condition?: Record<string, unknown>;

  @IsOptional()
  action?: Record<string, unknown>;

  @IsInt()
  @IsOptional()
  priority?: number;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsIn(['draft', 'active', 'archived'])
  @IsOptional()
  status?: string;
}

export class UpdateConfigurationRuleDto {
  @IsIn(RULE_TYPES)
  @IsOptional()
  rule_type?: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsOptional()
  condition?: Record<string, unknown>;

  @IsOptional()
  action?: Record<string, unknown>;

  @IsInt()
  @IsOptional()
  priority?: number;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsIn(['draft', 'active', 'archived'])
  @IsOptional()
  status?: string;
}

/* ------------------------------------------------------------- pricing rules */

export class CreatePricingRuleDto {
  @IsUUID()
  @IsOptional()
  product_id?: string;

  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsIn(PRICING_RULE_TYPES)
  @IsOptional()
  rule_type?: string;

  @IsOptional()
  condition?: Record<string, unknown>;

  @IsOptional()
  adjustment?: Record<string, unknown>;

  @IsInt()
  @IsOptional()
  priority?: number;

  @IsDate()
  @IsOptional()
  effective_from?: Date;

  @IsDate()
  @IsOptional()
  effective_to?: Date;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsIn(['draft', 'active', 'archived'])
  @IsOptional()
  status?: string;
}

export class UpdatePricingRuleDto {
  @IsUUID()
  @IsOptional()
  product_id?: string;

  @IsString()
  @IsOptional()
  code?: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsIn(PRICING_RULE_TYPES)
  @IsOptional()
  rule_type?: string;

  @IsOptional()
  condition?: Record<string, unknown>;

  @IsOptional()
  adjustment?: Record<string, unknown>;

  @IsInt()
  @IsOptional()
  priority?: number;

  @IsDate()
  @IsOptional()
  effective_from?: Date;

  @IsDate()
  @IsOptional()
  effective_to?: Date;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsIn(['draft', 'active', 'archived'])
  @IsOptional()
  status?: string;
}

/* ------------------------------------------------------------- configure engine */

export class ConfigureRequestDto {
  @IsUUID()
  product_id!: string;

  @IsOptional()
  selections?: Record<string, unknown>;
}

/* ------------------------------------------------------------- quotes */

export class CreateQuoteDto {
  @IsString()
  customer_id!: string;

  @IsString()
  @IsOptional()
  customer_name?: string;

  @IsString()
  @IsOptional()
  customer_email?: string;

  @IsUUID()
  @IsOptional()
  product_configuration_id?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsDate()
  @IsOptional()
  valid_until?: Date;

  @IsString()
  @IsOptional()
  terms_conditions?: string;

  @IsOptional()
  metadata?: Record<string, unknown>;
}

export class AddQuoteLineDto {
  @IsString()
  product_code!: string;

  @IsString()
  product_name!: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  @IsString()
  @IsOptional()
  unit?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  base_price?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  unit_price?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  adjustment_total?: number;

  @IsOptional()
  selected_options?: Record<string, unknown>;

  @IsOptional()
  applied_rules?: Record<string, unknown>;

  @IsOptional()
  attributes?: Record<string, unknown>;
}

export class SubmitQuoteDto {
  @IsString()
  @IsOptional()
  notes?: string;
}

export class RequestApprovalDto {
  @IsString()
  approver_role!: string;
}

export class DecideApprovalDto {
  @IsIn(APPROVAL_STATUS)
  status!: 'approved' | 'rejected';

  @IsString()
  @IsOptional()
  comment?: string;
}