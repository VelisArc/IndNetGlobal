import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const CATEGORIES = ['gst', 'vat', 'sales_tax'];

export class CreateTaxRateDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsString()
  jurisdiction!: string;

  @IsIn(CATEGORIES)
  @IsOptional()
  category?: string;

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

export class TaxLineDto {
  @IsString()
  description!: string;

  @IsNumber()
  @Min(0)
  taxable_amount!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  rate_pct?: number;

  @IsString()
  @IsOptional()
  tax_rate_code?: string;

  @IsBoolean()
  @IsOptional()
  exempt?: boolean;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  exemption_pct?: number;

  @IsIn(['forward', 'reverse'])
  @IsOptional()
  charge_basis?: string;
}

export class CreateTaxDocumentDto {
  @IsString()
  reference!: string;

  @IsIn(CATEGORIES)
  @IsOptional()
  category?: string;

  @IsString()
  supplier_region!: string;

  @IsString()
  recipient_region!: string;

  @IsDateString()
  document_date!: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaxLineDto)
  lines!: TaxLineDto[];

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateTaxExemptionDto {
  @IsString()
  code!: string;

  @IsString()
  customer_ref!: string;

  @IsString()
  @IsOptional()
  jurisdiction?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  exemption_pct?: number;

  @IsString()
  reason!: string;

  @IsDateString()
  valid_from!: string;

  @IsDateString()
  @IsOptional()
  valid_to?: string;
}