import {
  IsString,
  IsOptional,
  IsEnum,
  IsUrl,
  IsUUID,
  IsNumber,
  IsBoolean,
  IsArray,
  ValidateNested,
  IsInt,
  Min,
  Max,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProductStatus, ApiProductVisibility, ApiProtocol } from '../entities/api-product.entity';

export class AuthConfigDto {
  @IsEnum(['api_key', 'oauth2', 'jwt', 'basic', 'mutual_tls', 'custom'])
  type: string;

  @ValidateNested()
  @Type(() => Object)
  config: Record<string, any>;
}

export class RateLimitDto {
  @IsInt()
  @Min(1)
  requests_per_minute: number;

  @IsInt()
  @Min(1)
  requests_per_hour: number;

  @IsInt()
  @Min(1)
  requests_per_day: number;

  @IsInt()
  @Min(0)
  burst_allowance: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  custom_rules: Record<string, any>[];
}

export class QuotaDto {
  @IsInt()
  @Min(0)
  monthly_requests: number;

  @IsInt()
  @Min(0)
  daily_requests: number;

  @IsInt()
  @Min(0)
  concurrent_connections: number;

  @IsInt()
  @Min(0)
  bandwidth_mbps: number;
}

export class PricingTierDto {
  @IsString()
  name: string;

  @IsNumber()
  @Min(0)
  price: number;

  @IsEnum(['monthly', 'yearly', 'per_request'])
  interval: string;

  @IsInt()
  @Min(0)
  included_requests: number;

  @IsNumber()
  @Min(0)
  overage_price: number;

  @IsArray()
  @IsString({ each: true })
  features: string[];

  @ValidateNested()
  @Type(() => Object)
  limits: Record<string, any>;
}

export class PricingDto {
  @IsEnum(['free', 'freemium', 'tiered', 'usage_based', 'subscription', 'custom'])
  model: string;

  @IsString()
  currency: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PricingTierDto)
  tiers: PricingTierDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  free_tier?: {
    requests_per_month: number;
    features: string[];
  };
}

export class SlaDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  uptime_percentage: number;

  @IsInt()
  @Min(1)
  response_time_ms: number;

  @IsEnum(['community', 'standard', 'premium', 'enterprise'])
  support_level: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  penalty_clauses: Record<string, any>[];
}

export class CreateApiProductDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  long_description?: string;

  @IsOptional()
  @IsEnum(ApiProtocol)
  protocol?: ApiProtocol;

  @IsUrl()
  base_url: string;

  @IsOptional()
  @IsEnum(ApiProductVisibility)
  visibility?: ApiProductVisibility;

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsUrl()
  documentation_url?: string;

  @IsOptional()
  @IsUrl()
  terms_of_service_url?: string;

  @IsOptional()
  @IsUrl()
  privacy_policy_url?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  openapi_spec?: Record<string, any>;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  asyncapi_spec?: Record<string, any>;

  @IsOptional()
  @IsString()
  graphql_schema?: string;

  @IsOptional()
  @IsString()
  grpc_proto?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AuthConfigDto)
  auth_config?: AuthConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => RateLimitDto)
  rate_limits?: RateLimitDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => QuotaDto)
  quotas?: QuotaDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => PricingDto)
  pricing?: PricingDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SlaDto)
  sla?: SlaDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: Record<string, any>;
}

export class UpdateApiProductDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  long_description?: string;

  @IsOptional()
  @IsEnum(ApiProtocol)
  protocol?: ApiProtocol;

  @IsOptional()
  @IsUrl()
  base_url?: string;

  @IsOptional()
  @IsEnum(ApiProductStatus)
  status?: ApiProductStatus;

  @IsOptional()
  @IsEnum(ApiProductVisibility)
  visibility?: ApiProductVisibility;

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsUrl()
  documentation_url?: string;

  @IsOptional()
  @IsUrl()
  terms_of_service_url?: string;

  @IsOptional()
  @IsUrl()
  privacy_policy_url?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  openapi_spec?: Record<string, any>;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  asyncapi_spec?: Record<string, any>;

  @IsOptional()
  @IsString()
  graphql_schema?: string;

  @IsOptional()
  @IsString()
  grpc_proto?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AuthConfigDto)
  auth_config?: AuthConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => RateLimitDto)
  rate_limits?: RateLimitDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => QuotaDto)
  quotas?: QuotaDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => PricingDto)
  pricing?: PricingDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SlaDto)
  sla?: SlaDto;

  @IsOptional()
  @IsString()
  deprecation_notice?: string;

  @IsOptional()
  @IsUrl()
  migration_guide_url?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: Record<string, any>;
}

export class CreateApiVersionDto {
  @IsString()
  version: string;

  @IsOptional()
  @IsEnum(['alpha', 'beta', 'stable', 'deprecated', 'sunset'])
  status?: string;

  @IsOptional()
  @IsString()
  release_notes?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  openapi_spec?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  breaking_changes?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  migration_guide?: Record<string, any>;
}

export class CreateSubscriptionDto {
  @IsUUID()
  api_product_id: string;

  @IsOptional()
  @IsUUID()
  subscriber_id?: string;

  @IsOptional()
  @IsString()
  tier_name?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  tier_config?: Record<string, any>;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  custom_limits?: Record<string, any>;
}

export class CreateApiKeyDto {
  @IsString()
  name: string;

  @IsUUID()
  api_product_id: string;

  @IsOptional()
  @IsUUID()
  subscription_id?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scopes?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowed_ips?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowed_referrers?: string[];

  @IsOptional()
  @IsDateString()
  expires_at?: string;
}

export class CreateDocumentationDto {
  @IsUUID()
  api_product_id: string;

  @IsEnum(['getting_started', 'reference', 'tutorial', 'guide', 'changelog', 'faq', 'custom'])
  type: string;

  @IsString()
  title: string;

  @IsString()
  slug: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  content: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  order_index?: number;

  @IsOptional()
  @IsBoolean()
  is_published?: boolean;
}

export class CreateReviewDto {
  @IsUUID()
  api_product_id: string;

  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  pros?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  cons?: string[];
}

export class CreateChangelogDto {
  @IsUUID()
  api_product_id: string;

  @IsString()
  version: string;

  @IsEnum(['added', 'changed', 'deprecated', 'removed', 'fixed', 'security'])
  type: string;

  @IsString()
  description: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  details?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_breaking?: boolean;
}