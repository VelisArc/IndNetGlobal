import {
  IsString,
  IsOptional,
  IsNumber,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  Min,
  Max,
  IsArray,
  ValidateNested,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';

const DIRECTIONS = ['import', 'export'];
const DECLARATION_STATUSES = ['draft', 'classified', 'assessed', 'screening', 'held', 'cleared', 'rejected'];
const SCREENING_DISPOSITIONS = ['clear', 'review', 'blocked'];
const CERTIFICATE_STATUSES = ['issued', 'verified', 'expired', 'rejected'];

export class CreateClassificationDto {
  @IsString()
  @IsNotEmpty()
  hs_code!: string;

  @IsString()
  @IsNotEmpty()
  description!: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  duty_rate_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  tax_rate_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  cess_rate_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  anti_dumping_rate_pct?: number;

  @IsBoolean()
  @IsOptional()
  restricted?: boolean;

  @IsBoolean()
  @IsOptional()
  license_required?: boolean;
}

export class ClassificationStatusDto {
  @IsBoolean()
  active!: boolean;
}

export class CreateDeclarationDto {
  @IsString()
  @IsIn(DIRECTIONS)
  direction!: string;

  @IsString()
  @IsNotEmpty()
  port_code!: string;

  @IsString()
  @IsNotEmpty()
  counterparty_name!: string;

  @IsString()
  @IsNotEmpty()
  counterparty_country!: string;

  @IsNumber()
  @Min(0)
  invoice_value!: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  freight?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  insurance?: number;

  @IsString()
  @IsOptional()
  incoterm?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  currency_rate?: number;

  @IsString()
  @IsNotEmpty()
  hs_code!: string;

  @IsString()
  @IsNotEmpty()
  goods_description!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  quantity?: number;

  @IsString()
  @IsOptional()
  unit?: string;

  @IsString()
  @IsNotEmpty()
  origin_country!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class DeclarationStatusDto {
  @IsString()
  @IsIn(DECLARATION_STATUSES)
  status!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class AssessDutyDto {
  @IsNumber()
  @Min(0)
  @IsOptional()
  currency_rate?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  duty_rate_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  tax_rate_pct?: number;
}

export class WatchEntryDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsOptional()
  country?: string;

  @IsString()
  @IsOptional()
  program?: string;
}

export class ScreenPartyDto {
  @IsString()
  @IsOptional()
  party_name?: string;

  @IsString()
  @IsOptional()
  party_country?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WatchEntryDto)
  watchlist!: WatchEntryDto[];
}

export class ResolveScreeningDto {
  @IsString()
  @IsIn(SCREENING_DISPOSITIONS)
  disposition!: string;
}

export class CreateOriginCertificateDto {
  @IsString()
  @IsNotEmpty()
  certificate_number!: string;

  @IsString()
  @IsNotEmpty()
  issuing_authority!: string;

  @IsString()
  @IsNotEmpty()
  issuing_country!: string;

  @IsDateString()
  issue_date!: string;

  @IsDateString()
  expiry_date!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CertificateStatusDto {
  @IsString()
  @IsIn(CERTIFICATE_STATUSES)
  status!: string;
}

export { DIRECTIONS, DECLARATION_STATUSES, SCREENING_DISPOSITIONS, CERTIFICATE_STATUSES };
