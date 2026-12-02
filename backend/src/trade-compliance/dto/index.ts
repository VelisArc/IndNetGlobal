import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

import {
  EndUseCertificateType,
  ExportControlClassification,
  LicenseStatus,
  ScreeningDisposition,
  ScreeningList,
} from '../entities/trade-compliance.entity';

export class UpsertScreeningListDto {
  @IsEnum(ScreeningList)
  list_type!: ScreeningList;

  @IsString()
  @Length(2, 200)
  list_name!: string;

  @IsOptional()
  @IsString()
  source_url?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpsertDeniedPartyDto {
  @IsEnum(ScreeningList)
  list_type!: ScreeningList;

  @IsString()
  @Length(2, 500)
  name!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  aliases?: string[];

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  @Length(2, 100)
  country?: string;

  @IsOptional()
  @IsString()
  id_numbers?: string;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class BulkDeniedPartyDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpsertDeniedPartyDto)
  parties!: UpsertDeniedPartyDto[];
}

export class ScreenPartyDto {
  @IsString()
  @Length(2, 255)
  name!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  aliases?: string[];

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  @Length(2, 100)
  country?: string;

  @IsOptional()
  @IsString()
  id_numbers?: string;

  @IsString()
  @Length(2, 100)
  screened_entity_type!: string;

  @IsOptional()
  @IsUUID()
  screened_entity_id?: string;

  @IsOptional()
  @IsArray()
  @IsEnum(ScreeningList, { each: true })
  list_types?: ScreeningList[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  max_matches?: number;
}

export class BatchScreenDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScreenPartyDto)
  candidates!: ScreenPartyDto[];
}

export class ResolveScreeningDto {
  @IsEnum(ScreeningDisposition)
  disposition!: ScreeningDisposition;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpsertClassificationDto {
  @IsString()
  @Length(2, 200)
  product_name!: string;

  @IsEnum(ExportControlClassification)
  classification!: ExportControlClassification;

  @IsOptional()
  @IsString()
  @Length(2, 50)
  eccn?: string;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  usml_category?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  controls?: Record<string, any>;

  @IsOptional()
  @IsObject()
  license_requirements?: Record<string, any>;
}

export class ClassifyLookupDto {
  @IsString()
  @Length(2, 200)
  product_name!: string;

  @IsOptional()
  @IsString()
  @Length(2, 3)
  destination_country?: string;
}

export class LicenseCommodityDto {
  @IsOptional()
  @IsString()
  eccn?: string;

  @IsString()
  description!: string;

  @IsOptional()
  @IsString()
  quantity?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  value_usd?: number;
}

export class CreateLicenseDto {
  @IsOptional()
  @IsString()
  @Length(2, 100)
  license_number?: string;

  @IsEnum(['SGL', 'AGL', 'DGL', 'TSL', 'OTHER'])
  license_type!: string;

  @IsString()
  @Length(2, 500)
  description!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LicenseCommodityDto)
  commodity_details!: LicenseCommodityDto[];

  @IsObject()
  parties!: Record<string, any>;

  @IsOptional()
  @IsDateString()
  issue_date?: string;

  @IsOptional()
  @IsDateString()
  expiry_date?: string;

  @IsOptional()
  @IsString()
  conditions?: string;
}

export class UpdateLicenseDto {
  @IsOptional()
  @IsString()
  @Length(2, 500)
  description?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LicenseCommodityDto)
  commodity_details?: LicenseCommodityDto[];

  @IsOptional()
  @IsObject()
  parties?: Record<string, any>;

  @IsOptional()
  @IsDateString()
  issue_date?: string;

  @IsOptional()
  @IsDateString()
  expiry_date?: string;

  @IsOptional()
  @IsString()
  conditions?: string;
}

export class LicenseDecisionDto {
  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsDateString()
  expiry_date?: string;
}

export class UpsertCertificateDto {
  @IsEnum(EndUseCertificateType)
  type!: EndUseCertificateType;

  @IsString()
  @Length(2, 100)
  certificate_number!: string;

  @IsString()
  @Length(2, 200)
  issuing_authority!: string;

  @IsString()
  @Length(2, 100)
  issuing_country!: string;

  @IsDateString()
  issue_date!: string;

  @IsDateString()
  expiry_date!: string;

  @IsOptional()
  @IsString()
  commodity_description?: string;

  @IsOptional()
  @IsString()
  end_user_name?: string;

  @IsOptional()
  @IsString()
  end_user_address?: string;

  @IsOptional()
  @IsString()
  end_use_description?: string;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  file_path?: string;
}

export class VerifyCertificateDto {
  @IsEnum(['valid', 'expired', 'revoked', 'pending_verification'])
  status!: string;

  @IsOptional()
  @IsObject()
  verification_results?: Record<string, any>;
}

export class UpsertCountryRiskDto {
  @IsString()
  @Length(2, 3)
  country_code!: string;

  @IsString()
  @Length(2, 100)
  country_name!: string;

  @IsEnum(['low', 'medium', 'high', 'extreme', 'embargoed'])
  risk_level!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sanctions_programs?: string[];

  @IsOptional()
  @IsBoolean()
  is_embargoed?: boolean;

  @IsOptional()
  @IsBoolean()
  requires_license?: boolean;

  @IsOptional()
  @IsObject()
  special_requirements?: Record<string, any>;
}

export class ScreeningQueryDto {
  @IsOptional()
  @IsEnum(ScreeningDisposition)
  disposition?: ScreeningDisposition;

  @IsOptional()
  @IsEnum(ScreeningList)
  list_type?: ScreeningList;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}

export class LicenseQueryDto {
  @IsOptional()
  @IsEnum(LicenseStatus)
  status?: LicenseStatus;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}
