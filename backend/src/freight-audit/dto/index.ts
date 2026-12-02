import {
  IsArray,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const MODES = ['ftl', 'ltl', 'parcel', 'ocean', 'air', 'rail'];

export class CreateRateCardDto {
  @IsString()
  carrier!: string;

  @IsString()
  @IsOptional()
  origin?: string;

  @IsString()
  @IsOptional()
  destination?: string;

  @IsIn(MODES)
  @IsOptional()
  mode?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  base_rate?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  per_kg_rate?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  min_charge?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  fuel_surcharge_pct?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsDateString()
  @IsOptional()
  effective_from?: string;

  @IsDateString()
  @IsOptional()
  effective_to?: string;
}

export class UpdateRateCardDto {
  @IsString()
  @IsOptional()
  carrier?: string;

  @IsString()
  @IsOptional()
  origin?: string;

  @IsString()
  @IsOptional()
  destination?: string;

  @IsIn(MODES)
  @IsOptional()
  mode?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  base_rate?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  per_kg_rate?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  min_charge?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  fuel_surcharge_pct?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsDateString()
  @IsOptional()
  effective_from?: string;

  @IsDateString()
  @IsOptional()
  effective_to?: string;

  @IsIn(['active', 'inactive'])
  @IsOptional()
  status?: string;
}

export class CreateInvoiceDto {
  @IsString()
  carrier!: string;

  @IsString()
  invoice_number!: string;

  @IsString()
  @IsOptional()
  shipment_ref?: string;

  @IsString()
  @IsOptional()
  origin?: string;

  @IsString()
  @IsOptional()
  destination?: string;

  @IsIn(MODES)
  @IsOptional()
  mode?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  weight_kg?: number;

  @IsNumber()
  @Min(0)
  billed_amount!: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  fuel_surcharge?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  accessorials_total?: number;

  @IsUUID()
  @IsOptional()
  rate_card_id?: string;

  @IsDateString()
  @IsOptional()
  invoice_date?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class AuditSettingsDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  tolerance_pct?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  tolerance_abs?: number;
}

export class ResolveFindingDto {
  @IsIn(['accepted', 'waived', 'resolved'])
  status!: string;

  @IsString()
  @IsOptional()
  detail?: string;
}

export class InvoiceStatusDto {
  @IsIn(['approved', 'disputed', 'rejected'])
  status!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreatePaymentRunDto {
  @IsArray()
  @IsUUID('4', { each: true })
  invoice_ids!: string[];
}