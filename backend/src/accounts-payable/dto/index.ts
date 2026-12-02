import {
  IsArray,
  IsBoolean,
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

const STATUSES = [
  'draft',
  'pending_approval',
  'approved',
  'scheduled',
  'paid',
  'rejected',
  'on_hold',
];

export class InvoiceLineDto {
  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @Min(0)
  quantity!: number;

  @IsNumber()
  @Min(0)
  unit_price!: number;

  @IsString()
  @IsOptional()
  gl_account?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  ordered_quantity?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  ordered_unit_price?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  received_quantity?: number;
}

export class CreateInvoiceDto {
  @IsString()
  vendor_ref!: string;

  @IsString()
  @IsOptional()
  vendor_name?: string;

  @IsString()
  invoice_number!: string;

  @IsDateString()
  invoice_date!: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  payment_terms?: string;

  @IsString()
  @IsOptional()
  po_ref?: string;

  @IsString()
  @IsOptional()
  receipt_ref?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  tax_rate?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  early_discount_pct?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  early_discount_days?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  early_discount_net_days?: number;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  lines!: InvoiceLineDto[];
}

export class UpdateInvoiceDto {
  @IsString()
  @IsOptional()
  vendor_name?: string;

  @IsDateString()
  @IsOptional()
  invoice_date?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsString()
  @IsOptional()
  payment_terms?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  tax_rate?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  early_discount_pct?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  early_discount_days?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  early_discount_net_days?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class InvoiceStatusDto {
  @IsIn(STATUSES)
  status!: string;
}

export class RejectInvoiceDto {
  @IsString()
  reason!: string;
}

export class MatchInvoiceDto {
  @IsNumber()
  @Min(0)
  @IsOptional()
  quantity_tolerance_pct?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  amount_tolerance_pct?: number;
}

export class CreatePaymentRunDto {
  @IsString()
  name!: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsDateString()
  @IsOptional()
  scheduled_date?: string;

  @IsArray()
  @IsUUID('4', { each: true })
  invoice_ids!: string[];
}

export class ApprovePaymentRunDto {
  @IsBoolean()
  @IsOptional()
  override_independent_review?: boolean;
}

export class EarlyPaymentDto {
  @IsNumber()
  @Min(0)
  invoice_total!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  discount_pct!: number;

  @IsInt()
  @Min(0)
  discount_days!: number;

  @IsInt()
  @Min(0)
  net_days!: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  cost_of_capital_pct?: number;
}