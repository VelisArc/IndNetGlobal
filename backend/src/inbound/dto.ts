import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
  IsArray,
  ArrayMaxSize,
  ArrayMinSize,
} from 'class-validator';
import { INBOUND_STATUSES } from './entities/inbound.entity';
import type { InboundStatus } from './entities/inbound.entity';
import {
  RETURN_CREDIT_STATUSES,
  RETURN_REASON_CATEGORIES,
  RETURN_STATUSES,
  RETURN_TYPES,
} from './entities/inbound-return.entity';
import type {
  InboundReturnStatus,
  InboundReturnType,
  ReturnCreditStatus,
  ReturnReasonCategory,
} from './entities/inbound-return.entity';
import { MAX_STOCK_QUANTITY } from '../utils/quantity.util';
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
export class AllocateReceiptLotDto {
  @IsUUID() client_request_id: string;
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(100) lot_number: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(100) batch_number?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) manufacturing_date?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) expiry_date?: string;
  @Transform(trim) @IsString() @MinLength(3) @MaxLength(2000) reason: string;
  @IsBoolean() physical_stock_confirmed: boolean;
}
export class RevokeReceiptLotDto {
  @IsUUID() allocation_id: string;
  @Transform(trim) @IsString() @MinLength(3) @MaxLength(2000) reason: string;
}
export class CreateInboundDto {
  @IsUUID() warehouse_id: string;
  @IsUUID() item_id: string;
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(200) reference: string;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  supplier_name?: string;
  @IsOptional() @IsUUID() purchase_order_id?: string;
  @IsOptional() @IsUUID() order_line_id?: string;
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  @Max(MAX_STOCK_QUANTITY)
  expected_quantity: number;
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  expected_date: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}
export class UpdateInboundDto {
  @IsInt() @Min(1) version: number;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  reference?: string;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  supplier_name?: string;
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  @Max(MAX_STOCK_QUANTITY)
  expected_quantity?: number;
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  expected_date?: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}
export class ReceiveInboundDto {
  @IsInt() @Min(1) version: number;
  @IsUUID() client_request_id: string;
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(MAX_STOCK_QUANTITY)
  accepted_quantity: number;
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(MAX_STOCK_QUANTITY)
  rejected_quantity: number;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  delivery_reference?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) notes?: string;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lot_number?: string;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  batch_number?: string;
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  manufacturing_date?: string;
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  expiry_date?: string;
}
export class CancelInboundDto {
  @IsInt() @Min(1) version: number;
  @Transform(trim) @IsString() @MinLength(3) @MaxLength(2000) reason: string;
}
export class InboundQueryDto {
  @IsOptional() @IsIn(INBOUND_STATUSES) status?: InboundStatus;
  @IsOptional() @IsUUID() warehouse_id?: string;
  @IsOptional() @IsUUID() item_id?: string;
  @IsOptional() @IsIn(['true', 'false']) overdue?: string;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 25;
}
export class ItemQueryDto {
  @IsUUID() warehouse_id: string;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
}
export class SourceQueryDto {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
}

export class CreateReturnDto {
  @IsUUID() receipt_id: string;
  @IsUUID() client_request_id: string;
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  @Max(MAX_STOCK_QUANTITY)
  returned_quantity: number;
  @IsOptional() @IsIn(RETURN_TYPES) return_type?: InboundReturnType;
  @IsOptional() @IsBoolean() reopen_commitment?: boolean;
  @IsIn(RETURN_REASON_CATEGORIES) reason_category: ReturnReasonCategory;
  @Transform(trim) @IsString() @MinLength(3) @MaxLength(2000) reason_notes: string;
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  expected_resolution_date?: string;
  @IsOptional() @IsBoolean() expect_credit?: boolean;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) credit_amount?: number;
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z]{3}$/)
  credit_currency?: string;
}

export class UpdateReturnDto {
  @IsInt() @Min(1) version: number;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(150) carrier?: string;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  tracking_reference?: string;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  supplier_rma_reference?: string;
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  expected_resolution_date?: string;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  reason_notes?: string;
}

export class DispatchReturnDto {
  @IsInt() @Min(1) version: number;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(150) carrier?: string;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  tracking_reference?: string;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  supplier_rma_reference?: string;
}

export class AcknowledgeReturnDto {
  @IsInt() @Min(1) version: number;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  supplier_rma_reference?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) notes?: string;
}

export class CreateReturnCreditNoteDto {
  @IsInt() @Min(1) version: number;
  @IsOptional() @IsUUID() existing_credit_note_id?: string;
  @IsOptional() @IsUUID() original_invoice_id?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount?: number;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) reason?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(2000) notes?: string;
}

export class CloseReturnDto {
  @IsInt() @Min(1) version: number;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @IsBoolean() force_close?: boolean;
}

export class CancelReturnDto {
  @IsInt() @Min(1) version: number;
  @Transform(trim) @IsString() @MinLength(3) @MaxLength(2000) reason: string;
}

export class RecoverReturnDto {
  @IsOptional() @IsUUID() client_request_id?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 4 }) @Min(0.0001) @Max(MAX_STOCK_QUANTITY) quantity?: number;
  @IsInt() @Min(1) version: number;
  @Transform(trim) @IsString() @MinLength(3) @MaxLength(2000) reason: string;
  @IsBoolean() physical_return_confirmed: boolean;
  @IsBoolean() no_credit_confirmed: boolean;
}

export class ReturnQueryDto {
  @IsOptional() @IsIn(RETURN_STATUSES) status?: InboundReturnStatus;
  @IsOptional() @IsIn(RETURN_CREDIT_STATUSES) credit_status?: ReturnCreditStatus;
  @IsOptional() @IsIn(RETURN_TYPES) return_type?: InboundReturnType;
  @IsOptional()
  @IsIn(RETURN_REASON_CATEGORIES)
  reason_category?: ReturnReasonCategory;
  @IsOptional() @IsUUID() warehouse_id?: string;
  @IsOptional() @IsUUID() plan_id?: string;
  @IsOptional() @IsUUID() receipt_id?: string;
  @IsOptional() @IsIn(['true', 'false']) overdue?: string;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 25;
}

export class BulkImportPayloadDto {
  @IsOptional() @IsString() @MaxLength(5_242_880) csv?: string;
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  rows?: Record<string, unknown>[];
  @IsOptional() @IsUUID() warehouse_id?: string;
  @IsOptional() @IsBoolean() atomic?: boolean;
}

export class InboundPlanImportDto extends BulkImportPayloadDto {
  @IsOptional() @IsUUID() client_request_id?: string;
}
