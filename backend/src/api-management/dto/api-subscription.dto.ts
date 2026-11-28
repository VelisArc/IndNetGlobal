import {
  IsString,
  IsOptional,
  IsEnum,
  IsDate,
  IsNumber,
  IsUUID,
  IsObject,
  IsArray,
  ValidateNested,
  Min,
  Max,
  IsBoolean,
  IsUrl,
} from 'class-validator';

import { Type } from 'class-transformer';
import { ApiSubscriptionStatus, ApiSubscriptionPlan } from '../entities/api-subscription.entity';

export class CreateSubscriptionDto {
  @IsUUID()
  apiDefinitionId: string;

  @IsOptional()
  @IsUUID()
  subscriberId?: string;

  @IsEnum(ApiSubscriptionPlan)
  plan: ApiSubscriptionPlan;

  @IsOptional()
  @IsEnum(ApiSubscriptionStatus)
  status?: ApiSubscriptionStatus;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  startsAt?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expiresAt?: Date;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RateLimitOverrideDto)
  rateLimitOverride?: RateLimitOverrideDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EndpointAccessDto)
  allowedEndpoints?: EndpointAccessDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EndpointAccessDto)
  blockedEndpoints?: EndpointAccessDto[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ipWhitelist?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ipBlacklist?: string[];

  @IsOptional()
  @IsUrl()
  webhookUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  webhookEvents?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => NotificationPreferencesDto)
  notificationPreferences?: NotificationPreferencesDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => UsageQuotaDto)
  usageQuota?: UsageQuotaDto;

  @IsOptional()
  @IsEnum(['monthly', 'yearly', 'quarterly'])
  billingCycle?: 'monthly' | 'yearly' | 'quarterly';

  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsUUID()
  paymentMethodId?: string;
}

export class RateLimitOverrideDto {
  @IsNumber()
  @Min(1)
  requests: number;

  @IsNumber()
  @Min(1000)
  windowMs: number;

  @IsOptional()
  @IsEnum(['global', 'per_key', 'per_ip', 'per_user'])
  scope?: 'global' | 'per_key' | 'per_ip' | 'per_user';
}

export class EndpointAccessDto {
  @IsString()
  path: string;

  @IsArray()
  @IsString({ each: true })
  methods: string[];
}

export class NotificationPreferencesDto {
  @IsOptional()
  @IsBoolean()
  usageAlerts?: boolean;

  @IsOptional()
  @IsBoolean()
  limitWarnings?: boolean;

  @IsOptional()
  @IsBoolean()
  deprecationNotices?: boolean;

  @IsOptional()
  @IsBoolean()
  billingNotifications?: boolean;
}

export class UsageQuotaDto {
  @IsOptional()
  @IsNumber()
  @Min(1)
  requestsPerMonth?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  requestsPerDay?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  bandwidthPerMonthGb?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  concurrentConnections?: number;
}

export class UpdateSubscriptionDto {
  @IsOptional()
  @IsEnum(ApiSubscriptionPlan)
  plan?: ApiSubscriptionPlan;

  @IsOptional()
  @IsEnum(ApiSubscriptionStatus)
  status?: ApiSubscriptionStatus;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expiresAt?: Date;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RateLimitOverrideDto)
  rateLimitOverride?: RateLimitOverrideDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EndpointAccessDto)
  allowedEndpoints?: EndpointAccessDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EndpointAccessDto)
  blockedEndpoints?: EndpointAccessDto[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ipWhitelist?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ipBlacklist?: string[];

  @IsOptional()
  @IsUrl()
  webhookUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  webhookEvents?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => NotificationPreferencesDto)
  notificationPreferences?: NotificationPreferencesDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => UsageQuotaDto)
  usageQuota?: UsageQuotaDto;

  @IsOptional()
  @IsEnum(['monthly', 'yearly', 'quarterly'])
  billingCycle?: 'monthly' | 'yearly' | 'quarterly';

  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsUUID()
  paymentMethodId?: string;
}

export class SubscriptionQueryDto {
  @IsOptional()
  @IsUUID()
  apiDefinitionId?: string;

  @IsOptional()
  @IsEnum(ApiSubscriptionStatus)
  status?: ApiSubscriptionStatus;

  @IsOptional()
  @IsEnum(ApiSubscriptionPlan)
  plan?: ApiSubscriptionPlan;

  @IsOptional()
  @IsUUID()
  subscriberId?: string;
}

export class ApproveSubscriptionDto {
  @IsString()
  subscriptionId: string;
}

export class RejectSubscriptionDto {
  @IsString()
  subscriptionId: string;

  @IsString()
  reason: string;
}

export class CancelSubscriptionDto {
  @IsString()
  subscriptionId: string;

  @IsString()
  reason: string;
}

export class SuspendSubscriptionDto {
  @IsString()
  subscriptionId: string;

  @IsString()
  reason: string;
}

export class ReactivateSubscriptionDto {
  @IsString()
  subscriptionId: string;
}

export class RenewSubscriptionDto {
  @IsString()
  subscriptionId: string;

  @IsDate()
  @Type(() => Date)
  expiresAt: Date;
}

export class ChangePlanDto {
  @IsString()
  subscriptionId: string;

  @IsEnum(ApiSubscriptionPlan)
  plan: ApiSubscriptionPlan;

  @IsNumber()
  @Min(0)
  amount: number;

  @IsOptional()
  @IsString()
  currency?: string;
}

export class RecordUsageDto {
  @IsString()
  subscriptionId: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  requests?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  bandwidthGb?: number;
}

export class ResetUsageDto {
  @IsString()
  subscriptionId: string;
}

export class SubscriptionAnalyticsQueryDto {
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  dateFrom?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  dateTo?: Date;
}
