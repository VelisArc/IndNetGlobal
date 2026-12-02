import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDate,
  IsDecimal,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const TIERS = ['bronze', 'silver', 'gold', 'platinum'] as const;
const STATUSES = ['prospect', 'active', 'suspended', 'terminated'] as const;
const CLASSIFICATIONS = [
  'reseller',
  'distributor',
  'system_integrator',
  'value_added_reseller',
  'referral_partner',
  'consultant',
] as const;
const DEAL_STATUSES = [
  'registered',
  'accepted',
  'rejected',
  'in_pipeline',
  'won',
  'lost',
  'expired',
] as const;
const MDF_PROGRAM_STATUSES = ['draft', 'active', 'suspended', 'closed'] as const;
const MDF_CLAIM_STATUSES = [
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'paid',
  'clawed_back',
] as const;
const CERT_STATUSES = ['pending', 'certified', 'expired', 'revoked'] as const;
const LEAD_STATUSES = ['new', 'assigned', 'contacted', 'qualified', 'converted', 'rejected'] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class CreatePartnerDto {
  @IsString()
  @IsNotEmpty()
  partnerCode!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsIn(CLASSIFICATIONS)
  classification!: PartnerClassification;

  @IsIn(TIERS)
  @IsOptional()
  tier?: PartnerTier;

  @IsIn(STATUSES)
  @IsOptional()
  status?: PartnerStatus;

  @IsString()
  @IsOptional()
  contactName?: string;

  @IsEmail()
  @IsOptional()
  contactEmail?: string;

  @IsString()
  @IsOptional()
  contactPhone?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  city?: string;

  @IsString()
  @IsOptional()
  state?: string;

  @IsString()
  @IsOptional()
  postalCode?: string;

  @IsString()
  @IsOptional()
  country?: string;

  @IsString()
  @IsOptional()
  website?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdatePartnerDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsIn(CLASSIFICATIONS)
  @IsOptional()
  classification?: PartnerClassification;

  @IsIn(TIERS)
  @IsOptional()
  tier?: PartnerTier;

  @IsIn(STATUSES)
  @IsOptional()
  status?: PartnerStatus;

  @IsString()
  @IsOptional()
  contactName?: string;

  @IsEmail()
  @IsOptional()
  contactEmail?: string;

  @IsString()
  @IsOptional()
  contactPhone?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  city?: string;

  @IsString()
  @IsOptional()
  state?: string;

  @IsString()
  @IsOptional()
  postalCode?: string;

  @IsString()
  @IsOptional()
  country?: string;

  @IsString()
  @IsOptional()
  website?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class PartnerStatusDto {
  @IsIn(STATUSES)
  status!: PartnerStatus;
}

export class CreateDealRegistrationDto {
  @IsUUID()
  partnerId!: string;

  @IsString()
  @IsNotEmpty()
  dealName!: string;

  @IsString()
  @IsOptional()
  accountName?: string;

  @IsString()
  @IsOptional()
  contactName?: string;

  @IsEmail()
  @IsOptional()
  contactEmail?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  estimatedValue?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  estimatedMarginPct?: number;

  @Matches(DATE_RE, { message: 'expectedCloseOn must be YYYY-MM-DD' })
  @IsOptional()
  expectedCloseOn?: string;

  @IsString()
  @IsOptional()
  products?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateDealDto {
  @IsString()
  @IsOptional()
  dealName?: string;

  @IsString()
  @IsOptional()
  accountName?: string;

  @IsString()
  @IsOptional()
  contactName?: string;

  @IsEmail()
  @IsOptional()
  contactEmail?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  estimatedValue?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  estimatedMarginPct?: number;

  @IsIn(DEAL_STATUSES)
  @IsOptional()
  status?: DealStatus;

  @Matches(DATE_RE, { message: 'expectedCloseOn must be YYYY-MM-DD' })
  @IsOptional()
  expectedCloseOn?: string;

  @IsString()
  @IsOptional()
  products?: string;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsUUID()
  @IsOptional()
  crmOpportunityId?: string;
}

export class DealStatusDto {
  @IsIn(DEAL_STATUSES)
  status!: DealStatus;
}

export class CreateMdfProgramDto {
  @IsString()
  @IsNotEmpty()
  programCode!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @Min(0)
  totalBudget!: number;

  @Matches(DATE_RE, { message: 'startsOn must be YYYY-MM-DD' })
  @IsOptional()
  startsOn?: string;

  @Matches(DATE_RE, { message: 'endsOn must be YYYY-MM-DD' })
  @IsOptional()
  endsOn?: string;

  @IsIn(MDF_PROGRAM_STATUSES)
  @IsOptional()
  status?: MdfProgramStatus;

  @IsString()
  @IsOptional()
  eligibleTiers?: string;

  @IsString()
  @IsOptional()
  eligibleClassifications?: string;

  @IsString()
  @IsOptional()
  allowedActivities?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  maxClaimPerPartner?: number;
}

export class UpdateMdfProgramDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  totalBudget?: number;

  @Matches(DATE_RE, { message: 'startsOn must be YYYY-MM-DD' })
  @IsOptional()
  startsOn?: string;

  @Matches(DATE_RE, { message: 'endsOn must be YYYY-MM-DD' })
  @IsOptional()
  endsOn?: string;

  @IsIn(MDF_PROGRAM_STATUSES)
  @IsOptional()
  status?: MdfProgramStatus;

  @IsString()
  @IsOptional()
  eligibleTiers?: string;

  @IsString()
  @IsOptional()
  eligibleClassifications?: string;

  @IsString()
  @IsOptional()
  allowedActivities?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  maxClaimPerPartner?: number;
}

export class MdfProgramStatusDto {
  @IsIn(MDF_PROGRAM_STATUSES)
  status!: MdfProgramStatus;
}

export class CreateMdfClaimDto {
  @IsUUID()
  partnerId!: string;

  @IsUUID()
  programId!: string;

  @IsString()
  @IsNotEmpty()
  activityName!: string;

  @IsString()
  @IsOptional()
  activityDescription?: string;

  @Matches(DATE_RE, { message: 'activityDate must be YYYY-MM-DD' })
  @IsOptional()
  activityDate?: string;

  @IsNumber()
  @Min(0.01)
  claimAmount!: number;

  @IsString()
  @IsOptional()
  supportingEvidence?: string;
}

export class MdfClaimStatusDto {
  @IsIn(MDF_CLAIM_STATUSES)
  status!: MdfClaimStatus;

  @IsString()
  @IsOptional()
  reviewNotes?: string;
}

export class CreatePartnerCertificationDto {
  @IsUUID()
  partnerId!: string;

  @IsString()
  @IsNotEmpty()
  certificationName!: string;

  @IsString()
  @IsOptional()
  certificationType?: string;

  @IsIn(CERT_STATUSES)
  @IsOptional()
  status?: CertificationStatus;

  @Matches(DATE_RE, { message: 'certifiedOn must be YYYY-MM-DD' })
  @IsOptional()
  certifiedOn?: string;

  @Matches(DATE_RE, { message: 'expiresOn must be YYYY-MM-DD' })
  @IsOptional()
  expiresOn?: string;

  @IsString()
  @IsOptional()
  certificateNumber?: string;

  @IsString()
  @IsOptional()
  evidenceUrl?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdatePartnerCertificationDto {
  @IsString()
  @IsOptional()
  certificationName?: string;

  @IsString()
  @IsOptional()
  certificationType?: string;

  @IsIn(CERT_STATUSES)
  @IsOptional()
  status?: CertificationStatus;

  @Matches(DATE_RE, { message: 'certifiedOn must be YYYY-MM-DD' })
  @IsOptional()
  certifiedOn?: string;

  @Matches(DATE_RE, { message: 'expiresOn must be YYYY-MM-DD' })
  @IsOptional()
  expiresOn?: string;

  @IsString()
  @IsOptional()
  certificateNumber?: string;

  @IsString()
  @IsOptional()
  evidenceUrl?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CertificationStatusDto {
  @IsIn(CERT_STATUSES)
  status!: CertificationStatus;
}

export class CreateLeadDistributionDto {
  @IsUUID()
  partnerId!: string;

  @IsString()
  @IsNotEmpty()
  source!: string;

  @IsString()
  @IsOptional()
  accountName?: string;

  @IsString()
  @IsOptional()
  contactName?: string;

  @IsString()
  @IsOptional()
  contactEmail?: string;

  @IsString()
  @IsOptional()
  industry?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  estimatedValue?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateLeadDto {
  @IsString()
  @IsOptional()
  source?: string;

  @IsString()
  @IsOptional()
  accountName?: string;

  @IsString()
  @IsOptional()
  contactName?: string;

  @IsString()
  @IsOptional()
  contactEmail?: string;

  @IsString()
  @IsOptional()
  industry?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  estimatedValue?: number;

  @IsIn(LEAD_STATUSES)
  @IsOptional()
  status?: LeadStatus;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class LeadStatusDto {
  @IsIn(LEAD_STATUSES)
  status!: LeadStatus;
}

export class ScorePartnerDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  score!: number;
}

export type PartnerTier = (typeof TIERS)[number];
export type PartnerStatus = (typeof STATUSES)[number];
export type PartnerClassification = (typeof CLASSIFICATIONS)[number];
export type DealStatus = (typeof DEAL_STATUSES)[number];
export type MdfProgramStatus = (typeof MDF_PROGRAM_STATUSES)[number];
export type MdfClaimStatus = (typeof MDF_CLAIM_STATUSES)[number];
export type CertificationStatus = (typeof CERT_STATUSES)[number];
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export interface ListQuery {
  page?: number;
  limit?: number;
  status?: string;
  tier?: string;
  partnerId?: string;
  programId?: string;
  search?: string;
  from?: string;
  to?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
