import {
  IsString,
  IsEmail,
  IsOptional,
  IsArray,
  ValidateNested,
  IsDateString,
  IsUrl,
  IsBoolean,
  IsNumber,
  Min,
  Max,
  IsNotEmpty,
  IsIn,
  IsPositive,
  IsDecimal,
} from 'class-validator';
import { Type, plainToInstance } from 'class-transformer';
import type {
  InvoiceStatus,
} from '../entities/supplier-invoice.entity';
import type {
  MatchStatus,
  ExceptionReason,
} from '../entities/p2p-match.entity';

const STATUSES: InvoiceStatus[] = [
  'draft', 'submitted', 'matching', 'matched', 'exception',
  'approved_for_payment', 'paid', 'rejected', 'voided',
];

const MATCH_STATUSES: MatchStatus[] = ['matched', 'exception'];

export class InvoiceLineDto {
  @IsString()
  id!: string;

  @IsString()
  @IsOptional()
  po_line_id?: string | null;

  @IsString()
  @IsNotEmpty()
  component_name!: string;

  @IsNumber()
  @IsPositive()
  quantity!: number;

  @IsNumber()
  @IsPositive()
  unit_price!: number;

  @IsNumber()
  @IsPositive()
  total_price!: number;

  @IsNumber()
  @IsPositive()
  @IsOptional()
  received_quantity?: number | null;

  @IsNumber()
  @IsPositive()
  invoiced_quantity!: number;
}

export class CreateSupplierInvoiceDto {
  @IsString()
  @IsNotEmpty()
  po_id?: string;

  @IsString()
  @IsNotEmpty()
  invoice_number!: string;

  @IsString()
  @IsNotEmpty()
  supplier_id!: string;

  @IsString()
  @IsNotEmpty()
  supplier_name!: string;

  @IsNumber()
  @IsPositive()
  total_amount!: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsDateString()
  @IsOptional()
  invoice_date?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  line_items!: InvoiceLineDto[];

  @IsString()
  @IsOptional()
  reference_document?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class RunMatchDto {
  @IsString()
  @IsNotEmpty()
  invoice_id!: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  quantity_tolerance_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  price_tolerance_pct?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  amount_tolerance?: number;
}

export class ResolveExceptionDto {
  @IsString()
  @IsNotEmpty()
  match_id!: string;

  @IsIn(MATCH_STATUSES)
  match_status!: MatchStatus;

  @IsString()
  @IsOptional()
  resolution_notes?: string;
}

export class ApprovePaymentDto {
  @IsString()
  @IsNotEmpty()
  invoice_id!: string;

  @IsNumber()
  @IsPositive()
  amount!: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  payment_reference?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class SetToleranceDto {
  @IsString()
  @IsOptional()
  organization_id?: string;

  @IsBoolean()
  @IsOptional()
  is_default?: boolean;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  quantity_tolerance_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  price_tolerance_pct?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  amount_tolerance?: number;

  @IsBoolean()
  @IsOptional()
  enabled?: boolean;
}

export class SupplierInvoiceResponseDto {
  id!: string;
  organization_id!: string;
  po_id?: string | null;
  invoice_number!: string;
  supplier_id!: string;
  supplier_name!: string;
  total_amount!: number;
  currency!: string;
  status!: InvoiceStatus;
  match_result?: any;
  matched_amount!: number;
  exception_amount!: number;
  created_at!: Date;
  updated_at!: Date;

  static fromEntity(entity: any): SupplierInvoiceResponseDto {
    const dto = new SupplierInvoiceResponseDto();
    dto.id = entity.id;
    dto.organization_id = entity.organization_id;
    dto.po_id = entity.po_id;
    dto.invoice_number = entity.invoice_number;
    dto.supplier_id = entity.supplier_id;
    dto.supplier_name = entity.supplier_name;
    dto.total_amount = entity.total_amount;
    dto.currency = entity.currency;
    dto.status = entity.status;
    dto.match_result = entity.match_result;
    dto.matched_amount = entity.matched_amount;
    dto.exception_amount = entity.exception_amount;
    dto.created_at = entity.created_at;
    dto.updated_at = entity.updated_at;
    return dto;
  }
}

export class P2PMatchResponseDto {
  id!: string;
  invoice_id!: string;
  po_id?: string | null;
  receipt_id?: string | null;
  po_quantity!: number;
  received_quantity!: number;
  invoiced_quantity!: number;
  po_unit_price!: number;
  invoiced_unit_price!: number;
  po_amount!: number;
  invoiced_amount!: number;
  quantity_variance!: number;
  price_variance!: number;
  amount_variance!: number;
  match_status!: MatchStatus;
  exception_reasons?: ExceptionReason[] | null;
  created_at!: Date;

  static fromEntity(entity: any): P2PMatchResponseDto {
    const dto = new P2PMatchResponseDto();
    dto.id = entity.id;
    dto.invoice_id = entity.invoice_id;
    dto.po_id = entity.po_id;
    dto.receipt_id = entity.receipt_id;
    dto.po_quantity = entity.po_quantity;
    dto.received_quantity = entity.received_quantity;
    dto.invoiced_quantity = entity.invoiced_quantity;
    dto.po_unit_price = entity.po_unit_price;
    dto.invoiced_unit_price = entity.invoiced_unit_price;
    dto.po_amount = entity.po_amount;
    dto.invoiced_amount = entity.invoiced_amount;
    dto.quantity_variance = entity.quantity_variance;
    dto.price_variance = entity.price_variance;
    dto.amount_variance = entity.amount_variance;
    dto.match_status = entity.match_status;
    dto.exception_reasons = entity.exception_reasons;
    dto.created_at = entity.created_at;
    return dto;
  }
}
