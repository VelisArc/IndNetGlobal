import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsPositive,
  IsDateString,
  IsEmail,
  IsPhoneNumber,
  IsNumber,
  Min,
  Max,
  IsBoolean,
  IsDecimal,
  IsArray,
  IsObject,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  PartnerTier,
  PartnerClassification,
  PartnerStatus,
  DealStatus,
  CommissionStatus,
  CommissionType,
} from '../entities/channel-partner.entity';

export class CreateChannelPartnerDto {
  @IsString()
  partnerCode: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  legalName?: string;

  @IsEnum(PartnerClassification)
  classification: PartnerClassification;

  @IsOptional()
  @IsEnum(PartnerTier)
  tier?: PartnerTier;

  @IsOptional()
  @IsEnum(PartnerStatus)
  status?: PartnerStatus;

  @IsOptional()
  @IsString()
  contactName?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsPhoneNumber()
  contactPhone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsString()
  countryCode?: string;

  @IsOptional()
  @IsString()
  taxId?: string;

  @IsOptional()
  @IsString()
  websiteUrl?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  commissionRate?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateChannelPartnerDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  legalName?: string;

  @IsOptional()
  @IsEnum(PartnerClassification)
  classification?: PartnerClassification;

  @IsOptional()
  @IsEnum(PartnerTier)
  tier?: PartnerTier;

  @IsOptional()
  @IsEnum(PartnerStatus)
  status?: PartnerStatus;

  @IsOptional()
  @IsString()
  contactName?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsPhoneNumber()
  contactPhone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsString()
  countryCode?: string;

  @IsOptional()
  @IsString()
  taxId?: string;

  @IsOptional()
  @IsString()
  websiteUrl?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  commissionRate?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ListChannelPartnersQuery {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(PartnerTier)
  tier?: PartnerTier;

  @IsOptional()
  @IsEnum(PartnerStatus)
  status?: PartnerStatus;

  @IsOptional()
  @IsEnum(PartnerClassification)
  classification?: PartnerClassification;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class CreatePartnerProgramDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(PartnerTier)
  tier: PartnerTier;

  @Type(() => Number)
  @IsDecimal()
  commissionRate: number;

  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  @Min(0)
  minAnnualRevenue?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minDealCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  @Min(0)
  discountAllowed?: number;

  @IsOptional()
  @IsObject()
  benefits?: Record<string, any>;

  @IsOptional()
  @IsObject()
  requirements?: Record<string, any>;

  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @IsOptional()
  @IsDateString()
  effectiveTo?: string;
}

export class CreateDealRegistrationDto {
  @IsString()
  dealName: string;

  @IsUUID()
  partnerId: string;

  @IsUUID()
  partnerProgramId?: string;

  @IsString()
  customerName: string;

  @IsOptional()
  @IsString()
  customerContact?: string;

  @IsOptional()
  @IsEmail()
  customerEmail?: string;

  @IsOptional()
  @IsString()
  opportunityDescription?: string;

  @Type(() => Number)
  @IsDecimal()
  @Min(0)
  estimatedValue: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsDateString()
  protectionExpiry?: string;
}

export class UpdateDealRegistrationDto {
  @IsOptional()
  @IsString()
  dealName?: string;

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsOptional()
  @IsString()
  customerContact?: string;

  @IsOptional()
  @IsEmail()
  customerEmail?: string;

  @IsOptional()
  @IsString()
  opportunityDescription?: string;

  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  @Min(0)
  estimatedValue?: number;

  @IsOptional()
  @IsEnum(DealStatus)
  status?: DealStatus;

  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  @Min(0)
  actualValue?: number;

  @IsOptional()
  @IsString()
  rejectionReason?: string;
}

export class CreatePartnerCommissionDto {
  @IsUUID()
  partnerId: string;

  @IsUUID()
  dealRegistrationId?: string;

  @IsEnum(CommissionType)
  type: CommissionType;

  @Type(() => Number)
  @IsDecimal()
  @Min(0)
  baseAmount: number;

  @Type(() => Number)
  @IsDecimal()
  @Min(0)
  @Max(100)
  commissionRate: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsDateString()
  earnedDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class ApproveCommissionDto {
  @IsString()
  notes?: string;
}

export class PayCommissionDto {
  @IsString()
  paymentReference: string;
}

export interface PartnerStats {
  totalPartners: number;
  activePartners: number;
  byTier: Record<string, number>;
  byStatus: Record<string, number>;
  totalLifetimeRevenue: number;
  totalLifetimeCommission: number;
  openDeals: number;
  pendingCommissions: number;
}

export interface DealStats {
  totalDeals: number;
  byStatus: Record<string, number>;
  totalEstimatedValue: number;
  totalActualValue: number;
  totalCommission: number;
  conversionRate: number;
}
