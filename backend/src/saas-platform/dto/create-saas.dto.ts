import { IsString, IsOptional, IsEnum, IsObject, IsUUID, IsInt, Min, Max, IsArray, IsBoolean, IsNumber, ValidateNested, IsUrl } from 'class-validator';
import { Type } from 'class-transformer';
import { SaaSTenantStatus, SaaSTenantTier, SaaSSubscriptionStatus, SaaSBillingInterval } from '../entities/saas-tenant.entity';

export class CreateSaaSTenantDto {
  @IsOptional()
  @IsString()
  domain?: string;

  @IsOptional()
  @IsString()
  subdomain?: string;

  @IsOptional()
  @IsObject()
  features?: Record<string, boolean>;

  @IsOptional()
  @IsObject()
  limits?: Record<string, any>;

  @IsOptional()
  @IsObject()
  billingInfo?: Record<string, any>;

  @IsOptional()
  @IsObject()
  branding?: Record<string, any>;

  @IsOptional()
  @IsObject()
  customDomain?: Record<string, any>;

  @IsOptional()
  @IsObject()
  ssoConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  integrations?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateSaaSPlanDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(SaaSTenantTier)
  tier: SaaSTenantTier;

  @IsNumber()
  @Min(0)
  monthlyPrice: number;

  @IsNumber()
  @Min(0)
  annualPrice: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsObject()
  features?: Record<string, any>;

  @IsOptional()
  @IsObject()
  limits?: Record<string, any>;

  @IsOptional()
  @IsObject()
  usagePricing?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isPopular?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsOptional()
  @IsString()
  stripePriceIdMonthly?: string;

  @IsOptional()
  @IsString()
  stripePriceIdAnnual?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateSaaSSubscriptionDto {
  @IsUUID()
  planId: string;

  @IsEnum(SaaSBillingInterval)
  billingInterval: SaaSBillingInterval;

  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;

  @IsOptional()
  @IsObject()
  trialConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;
}

export class RecordUsageDto {
  @IsString()
  metric: string;

  @IsInt()
  @Min(1)
  quantity: number;

  @Type(() => Date)
  periodStart: Date;

  @Type(() => Date)
  periodEnd: Date;

  @IsOptional()
  @IsObject()
  dimensions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateSaaSFeatureFlagDto {
  @IsString()
  flagKey: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsObject()
  targetingRules?: Record<string, any>;

  @IsOptional()
  @IsObject()
  variants?: Record<string, any>;

  @IsOptional()
  @IsObject()
  defaultVariant?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateSaaSWebhookDto {
  @IsUrl()
  url: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  events?: string[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateSaaSApiKeyDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissions?: string[];

  @IsOptional()
  @IsObject()
  rateLimit?: Record<string, any>;

  @IsOptional()
  @Type(() => Date)
  expiresAt?: Date;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class EvaluateFeatureFlagDto {
  @IsObject()
  context: Record<string, any>;
}

export class GenerateInvoiceDto {
  @IsUUID()
  subscriptionId: string;

  @Type(() => Date)
  periodStart: Date;

  @Type(() => Date)
  periodEnd: Date;
}