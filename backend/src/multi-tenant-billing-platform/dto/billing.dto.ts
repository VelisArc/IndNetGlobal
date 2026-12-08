import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  ValidateNested,
  IsArray,
  IsNumber,
  Min,
  Max,
  IsBoolean,
  IsDate,
  IsEmail,
  IsUrl,
  IsInt,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  TenantStatus,
  BillingModel,
  InvoiceStatus,
  PaymentStatus,
  SubscriptionStatus,
  PlanInterval,
} from '../entities/billing.entity';

export class TenantSettingsDto {
  @ApiProperty()
  @IsString()
  timezone: string;

  @ApiProperty()
  @IsString()
  currency: string;

  @ApiProperty()
  @IsString()
  language: string;

  @ApiProperty()
  @IsString()
  dateFormat: string;

  @ApiProperty()
  @IsString()
  numberFormat: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  features: string[];

  @ApiProperty()
  @IsObject()
  limits: Record<string, number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customDomain?: string;

  @ApiProperty()
  @IsBoolean()
  ssoEnabled: boolean;

  @ApiProperty()
  @IsBoolean()
  mfaRequired: boolean;
}

export class TenantBrandingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  secondaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  faviconUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  emailTemplate?: string;
}

export class TenantMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  industry?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  size?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  region?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  salesRep?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referralCode?: string;
}

export class BillingContactDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  address?: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taxId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  taxExempt?: boolean;
}

export class CreateTenantDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  slug: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(TenantStatus)
  status?: TenantStatus = TenantStatus.TRIAL;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(BillingModel)
  billingModel?: BillingModel = BillingModel.SUBSCRIPTION;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TenantSettingsDto)
  settings?: TenantSettingsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TenantBrandingDto)
  branding?: TenantBrandingDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TenantMetadataDto)
  metadata?: TenantMetadataDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => BillingContactDto)
  billingContact: BillingContactDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  trialEndsAt?: Date;
}

export class UpdateTenantDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(TenantStatus)
  status?: TenantStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(BillingModel)
  billingModel?: BillingModel;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TenantSettingsDto)
  settings?: TenantSettingsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TenantBrandingDto)
  branding?: TenantBrandingDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TenantMetadataDto)
  metadata?: TenantMetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => BillingContactDto)
  billingContact?: BillingContactDto;
}

export class PlanPricingDto {
  @ApiProperty()
  @IsEnum(BillingModel)
  model: BillingModel;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  basePrice: number;

  @ApiProperty()
  @IsString()
  currency: string;

  @ApiProperty()
  @IsEnum(PlanInterval)
  interval: PlanInterval;

  @ApiProperty()
  @IsInt()
  @Min(1)
  intervalCount: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  trialDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  setupFee?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  tiers?: Array<{
    name: string;
    minUnits: number;
    maxUnits?: number;
    pricePerUnit: number;
    flatFee?: number;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  usageBased?: {
    metric: string;
    pricePerUnit: number;
    includedUnits?: number;
    overagePrice?: number;
  };
}

export class PlanFeaturesDto {
  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  included: string[];

  @ApiProperty()
  @IsObject()
  limits: Record<string, number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  addOns?: Array<{
    name: string;
    price: number;
    description: string;
  }>;
}

export class CreatePlanDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  slug: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => PlanPricingDto)
  pricing: PlanPricingDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PlanFeaturesDto)
  features?: PlanFeaturesDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number = 0;
}

export class SubscriptionPricingDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  basePrice: number;

  @ApiProperty()
  @IsString()
  currency: string;

  @ApiProperty()
  @IsEnum(PlanInterval)
  interval: PlanInterval;

  @ApiProperty()
  @IsInt()
  @Min(1)
  intervalCount: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  discounts?: Array<{
    type: 'percentage' | 'fixed' | 'trial';
    value: number;
    duration?: number;
    description: string;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  taxes?: Array<{
    name: string;
    rate: number;
    inclusive: boolean;
  }>;
}

export class CreateSubscriptionDto {
  @ApiProperty()
  @IsUUID()
  tenantId: string;

  @ApiProperty()
  @IsUUID()
  planId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(SubscriptionStatus)
  status?: SubscriptionStatus = SubscriptionStatus.INCOMPLETE;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SubscriptionPricingDto)
  pricing?: SubscriptionPricingDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  trialEnd?: Date;
}

export class UpdateSubscriptionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  planId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(SubscriptionStatus)
  status?: SubscriptionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  cancelAtPeriodEnd?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: Record<string, any>;
}

export class InvoiceLineItemDto {
  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  quantity: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  unitPrice: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  taxRate: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateInvoiceDto {
  @ApiProperty()
  @IsUUID()
  tenantId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subscriptionId?: string;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineItemDto)
  lineItems: InvoiceLineItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  dueDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  billingPeriod?: {
    start: Date;
    end: Date;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: Record<string, any>;
}

export class CreatePaymentDto {
  @ApiProperty()
  @IsUUID()
  tenantId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  invoiceId?: string;

  @ApiProperty()
  @IsString()
  provider: string;

  @ApiProperty()
  @IsString()
  providerPaymentId: string;

  @ApiProperty()
  @IsString()
  providerPaymentMethodId: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => Object)
  amount: {
    amount: number;
    currency: string;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: Record<string, any>;
}

export class RecordUsageDto {
  @ApiProperty()
  @IsUUID()
  tenantId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subscriptionId?: string;

  @ApiProperty()
  @IsString()
  metric: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  quantity: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  dimensions?: Record<string, string>;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  periodStart: Date;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  periodEnd: Date;
}

export class BulkUsageDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecordUsageDto)
  records: RecordUsageDto[];
}

export class CreditDto {
  @ApiProperty()
  @IsUUID()
  tenantId: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => Object)
  amount: {
    amount: number;
    currency: string;
  };

  @ApiProperty()
  @IsEnum(['promotional', 'refund', 'goodwill', 'referral', 'downgrade', 'migration'])
  type: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expiresAt?: Date;
}

export class WebhookDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tenantId?: string;

  @ApiProperty()
  @IsUrl()
  url: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  events: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  secret?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  retryPolicy?: {
    maxRetries: number;
    backoffMultiplier: number;
    maxBackoffSeconds: number;
  };
}

export class DunningPolicyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tenantId?: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  rules: Array<{
    daysPastDue: number;
    action: 'email' | 'sms' | 'webhook' | 'suspend' | 'cancel';
    templateId?: string;
    webhookUrl?: string;
    retryPayment: boolean;
  }>;
}