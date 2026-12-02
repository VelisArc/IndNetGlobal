import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

const TAX_SYSTEMS = ['vat', 'gst', 'sales_tax', 'hst', 'consumption_tax'];
const FILING_FREQUENCIES = ['monthly', 'quarterly', 'annual'];
const RATE_CATEGORIES = ['standard', 'reduced', 'super_reduced', 'zero', 'exempt'];
const SUPPLY_TYPES = ['goods', 'services'];
const EXEMPTION_KINDS = [
  'resale',
  'manufacturing',
  'government',
  'diplomatic',
  'charitable',
  'agricultural',
  'export',
  'other',
];
const DIRECTIONS = ['sale', 'purchase'];
const ROUNDING = ['line', 'invoice', 'bankers'];

export class CreateJurisdictionDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsString()
  @Min(2)
  @Max(2)
  country!: string;

  @IsIn(TAX_SYSTEMS)
  @IsOptional()
  tax_system?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  base_rate_pct?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsIn(FILING_FREQUENCIES)
  @IsOptional()
  filing_frequency?: string;

  @IsBoolean()
  @IsOptional()
  reverse_charge?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateRateDto {
  @IsUUID()
  jurisdiction_id!: string;

  @IsIn(RATE_CATEGORIES)
  @IsOptional()
  category?: string;

  @IsIn(SUPPLY_TYPES)
  @IsOptional()
  supply_type?: string;

  @IsString()
  @IsOptional()
  region?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  rate_pct!: number;

  @IsDateString()
  effective_from!: string;

  @IsDateString()
  @IsOptional()
  effective_to?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateCertificateDto {
  @IsString()
  code!: string;

  @IsUUID()
  jurisdiction_id!: string;

  @IsString()
  party_name!: string;

  @IsIn(EXEMPTION_KINDS)
  @IsOptional()
  exemption_kind?: string;

  @IsDateString()
  issued_on!: string;

  @IsDateString()
  @IsOptional()
  expires_on?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class DetermineTaxDto {
  @IsString()
  reference!: string;

  @IsUUID()
  jurisdiction_id!: string;

  @IsIn(DIRECTIONS)
  @IsOptional()
  direction?: string;

  @IsIn(SUPPLY_TYPES)
  @IsOptional()
  supply_type?: string;

  @IsIn(RATE_CATEGORIES)
  @IsOptional()
  category?: string;

  @IsString()
  @IsOptional()
  region?: string;

  @IsNumber()
  @Min(0)
  taxable_base!: number;

  @IsUUID()
  @IsOptional()
  certificate_id?: string;

  @IsIn(ROUNDING)
  @IsOptional()
  rounding_method?: string;

  @IsDateString()
  @IsOptional()
  determined_at?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class PrepareFilingDto {
  @IsUUID()
  jurisdiction_id!: string;

  @IsString()
  period!: string;
}