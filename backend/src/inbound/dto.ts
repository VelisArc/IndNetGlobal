import { Transform, Type } from 'class-transformer';
import {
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
} from 'class-validator';
import { INBOUND_STATUSES } from './entities/inbound.entity';
import type { InboundStatus } from './entities/inbound.entity';
import {
  INBOUND_RETURN_DISPOSITIONS,
  INBOUND_RETURN_REASONS,
  INBOUND_RETURN_RECOVERY_STATUSES,
  INBOUND_RETURN_STATUSES,
} from './entities/supplier-return.entity';
import type {
  InboundReturnDisposition,
  InboundReturnReason,
  InboundReturnRecoveryStatus,
  InboundReturnStatus,
} from './entities/supplier-return.entity';
import { INBOUND_LANDED_COST_TYPES } from './entities/landed-cost.entity';
import type { InboundLandedCostType } from './entities/landed-cost.entity';
import { MAX_STOCK_QUANTITY } from '../utils/quantity.util';
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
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
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000000000)
  unit_cost?: number;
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
export class ReceiptQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 25;
}
export class CreateInboundReturnDto {
  @IsUUID() receipt_id: string;
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  @Max(MAX_STOCK_QUANTITY)
  quantity: number;
  @IsIn(INBOUND_RETURN_REASONS) reason: InboundReturnReason;
  @IsIn(INBOUND_RETURN_DISPOSITIONS)
  disposition: InboundReturnDisposition;
  @Transform(trim) @IsString() @MinLength(3) @MaxLength(2000) notes: string;
  @IsUUID() client_request_id: string;
}
export class ApproveInboundReturnDto {
  @IsInt() @Min(1) version: number;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(2000) notes?: string;
}
export class CompleteInboundReturnDto {
  @IsInt() @Min(1) version: number;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(2000) notes?: string;
}
export class CancelInboundReturnDto {
  @IsInt() @Min(1) version: number;
  @Transform(trim) @IsString() @MinLength(3) @MaxLength(2000) reason: string;
}
export class InboundReturnQueryDto {
  @IsOptional() @IsIn(INBOUND_RETURN_STATUSES) status?: InboundReturnStatus;
  @IsOptional()
  @IsIn(INBOUND_RETURN_DISPOSITIONS)
  disposition?: InboundReturnDisposition;
  @IsOptional()
  @IsIn(INBOUND_RETURN_RECOVERY_STATUSES)
  recovery_status?: InboundReturnRecoveryStatus;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 25;
}
export class AcknowledgeSupplierReturnDto {
  @IsInt() @Min(1) version: number;
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  supplier_rma_number: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(2000) notes?: string;
}
export class CreateReturnReplacementPlanDto {
  @IsInt() @Min(1) version: number;
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  expected_date: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(2000) notes?: string;
}
export class ReconcileReturnCreditDto {
  @IsInt() @Min(1) version: number;
  @IsOptional() @IsUUID() credit_note_invoice_id?: string;
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(1000000000)
  credit_amount?: number;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(10) currency?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) reason?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(2000) notes?: string;
}
export class DisputeSupplierReturnDto {
  @IsInt() @Min(1) version: number;
  @Transform(trim) @IsString() @MinLength(3) @MaxLength(2000) reason: string;
}
export class CreateLandedCostDto {
  @IsUUID() receipt_id: string;
  @IsIn(INBOUND_LANDED_COST_TYPES) cost_type: InboundLandedCostType;
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  description: string;
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(1000000000)
  amount: number;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(10) currency?: string;
  @IsOptional() @IsUUID() invoice_id?: string;
  @IsUUID() client_request_id: string;
}
export class LandedCostQueryDto {
  @IsOptional() @IsIn(INBOUND_LANDED_COST_TYPES) cost_type?: InboundLandedCostType;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 25;
}
