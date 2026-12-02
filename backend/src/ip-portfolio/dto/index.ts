import {
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export const IP_ASSET_TYPES = [
  'patent',
  'trademark',
  'copyright',
  'trade_secret',
  'design',
] as const;

export const IP_ASSET_STATUSES = [
  'draft',
  'pending',
  'granted',
  'active',
  'expired',
  'abandoned',
  'rejected',
] as const;

export const IP_FILING_TYPES = [
  'provisional',
  'non_provisional',
  'pct',
  'national_phase',
  'divisional',
  'continuation',
] as const;

export const IP_DOCUMENT_TYPES = [
  'specification',
  'claims',
  'drawings',
  'office_action',
  'response',
  'certificate',
  'assignment',
  'license',
] as const;

export const IP_MAINTENANCE_STATUSES = ['due', 'paid', 'grace', 'lapsed'] as const;

export class CreateIPAssetDto {
  @IsString()
  docket_number!: string;

  @IsIn(IP_ASSET_TYPES)
  @IsOptional()
  type?: string;

  @IsString()
  title!: string;

  @IsString()
  @IsOptional()
  country?: string;

  @IsString()
  @IsOptional()
  jurisdiction?: string;

  @IsString()
  @IsOptional()
  application_number?: string;

  @IsIn(IP_FILING_TYPES)
  @IsOptional()
  filing_type?: string;

  @IsDateString()
  @IsOptional()
  filing_date?: string;

  @IsDateString()
  @IsOptional()
  priority_date?: string;

  @IsString()
  @IsOptional()
  publication_number?: string;

  @IsDateString()
  @IsOptional()
  publication_date?: string;

  @IsString()
  @IsOptional()
  grant_number?: string;

  @IsDateString()
  @IsOptional()
  grant_date?: string;

  @IsDateString()
  @IsOptional()
  expiry_date?: string;

  @IsIn(IP_ASSET_STATUSES)
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  inventors?: string;

  @IsString()
  @IsOptional()
  assignee?: string;

  @IsString()
  @IsOptional()
  attorney?: string;

  @IsString()
  @IsOptional()
  attorney_docket?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateIPAssetDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsIn(IP_ASSET_TYPES)
  @IsOptional()
  type?: string;

  @IsString()
  @IsOptional()
  country?: string;

  @IsString()
  @IsOptional()
  jurisdiction?: string;

  @IsString()
  @IsOptional()
  application_number?: string;

  @IsIn(IP_FILING_TYPES)
  @IsOptional()
  filing_type?: string;

  @IsDateString()
  @IsOptional()
  filing_date?: string;

  @IsDateString()
  @IsOptional()
  priority_date?: string;

  @IsString()
  @IsOptional()
  publication_number?: string;

  @IsDateString()
  @IsOptional()
  publication_date?: string;

  @IsString()
  @IsOptional()
  grant_number?: string;

  @IsDateString()
  @IsOptional()
  grant_date?: string;

  @IsDateString()
  @IsOptional()
  expiry_date?: string;

  @IsString()
  @IsOptional()
  inventors?: string;

  @IsString()
  @IsOptional()
  assignee?: string;

  @IsString()
  @IsOptional()
  attorney?: string;

  @IsString()
  @IsOptional()
  attorney_docket?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class IPAssetStatusDto {
  @IsIn(IP_ASSET_STATUSES)
  status!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateMaintenanceFeeDto {
  @IsUUID()
  asset_id!: string;

  @IsInt()
  @Min(1)
  @Max(99)
  fee_number!: number;

  @IsDateString()
  due_date!: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsInt()
  @Min(0)
  @Max(365)
  @IsOptional()
  grace_period_days?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class PayMaintenanceFeeDto {
  @IsNumber()
  @Min(0)
  @IsOptional()
  paid_amount?: number;

  @IsDateString()
  @IsOptional()
  paid_at?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateIPDocumentDto {
  @IsUUID()
  asset_id!: string;

  @IsIn(IP_DOCUMENT_TYPES)
  @IsOptional()
  type?: string;

  @IsString()
  title!: string;

  @IsString()
  @IsOptional()
  file_path?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  file_size?: number;

  @IsString()
  @IsOptional()
  mime_type?: string;

  @IsDateString()
  @IsOptional()
  document_date?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  page_count?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateIPAgreementDto {
  @IsUUID()
  asset_id!: string;

  @IsIn(['license', 'assignment'])
  @IsOptional()
  type?: string;

  @IsString()
  counterparty!: string;

  @IsString()
  @IsOptional()
  agreement_number?: string;

  @IsDateString()
  @IsOptional()
  effective_date?: string;

  @IsDateString()
  @IsOptional()
  expiration_date?: string;

  @IsString()
  @IsOptional()
  territory?: string;

  @IsString()
  @IsOptional()
  field_of_use?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  royalty_rate?: number;

  @IsString()
  @IsOptional()
  royalty_basis?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  minimum_annual_royalty?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class RoyaltyCalculationDto {
  @IsNumber()
  @Min(0)
  revenue!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  rate_percent?: number;

  @IsString()
  @IsOptional()
  basis?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  minimum_annual?: number;
}

export class TermCalculationDto {
  @IsDateString()
  @IsOptional()
  filing_date?: string;

  @IsDateString()
  @IsOptional()
  registration_date?: string;

  @IsInt()
  @Min(0)
  @Max(3650)
  @IsOptional()
  adjustments_days?: number;
}

export class BulkIPAssetDto {
  @IsArray()
  @IsUUID('4', { each: true })
  @ValidateNested({ each: true })
  @Type(() => CreateIPAssetDto)
  assets!: CreateIPAssetDto[];
}

// Advanced Portfolio DTOs

export class ExportPortfolioDto {
  @IsIn(['patent', 'trademark', 'copyright', 'trade_secret', 'design'])
  @IsOptional()
  type?: string;

  @IsIn(IP_ASSET_STATUSES)
  @IsOptional()
  status?: string;

  @IsIn(['csv', 'json'])
  @IsOptional()
  format?: string;
}

export class RoyaltyForecastDto {
  @IsInt()
  @Min(1)
  @Max(10)
  @IsOptional()
  years?: number;
}

export class BatchStatusUpdateDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BatchStatusUpdateItemDto)
  updates!: BatchStatusUpdateItemDto[];
}

export class BatchStatusUpdateItemDto {
  @IsUUID()
  id!: string;

  @IsIn(['draft', 'pending', 'granted', 'active', 'expired', 'abandoned', 'rejected'])
  status!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ShareTokenDto {
  @IsInt()
  @Min(1)
  @Max(168)
  @IsOptional()
  expiresInHours?: number;
}
