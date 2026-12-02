import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsPositive,
  IsNumber,
  Min,
  Max,
  IsDateString,
  IsBoolean,
  IsArray,
  IsObject,
  IsDecimal,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PosTerminalStatus, PosTerminalType, PosTransactionStatus, PosPaymentMethod } from '../entities/pos-transaction.entity';

export class CreatePosTerminalDto {
  @IsString()
  terminalCode: string;

  @IsString()
  name: string;

  @IsEnum(PosTerminalType)
  type: PosTerminalType;

  @IsOptional()
  @IsEnum(PosTerminalStatus)
  status?: PosTerminalStatus;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsString()
  storeName?: string;

  @IsOptional()
  @IsString()
  deviceId?: string;

  @IsOptional()
  @IsString()
  ipAddress?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdatePosTerminalDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEnum(PosTerminalType)
  type?: PosTerminalType;

  @IsOptional()
  @IsEnum(PosTerminalStatus)
  status?: PosTerminalStatus;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsString()
  storeName?: string;

  @IsOptional()
  @IsString()
  deviceId?: string;

  @IsOptional()
  @IsString()
  ipAddress?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ListPosTerminalsQuery {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(PosTerminalStatus)
  status?: PosTerminalStatus;

  @IsOptional()
  @IsEnum(PosTerminalType)
  type?: PosTerminalType;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class PosTransactionLineInput {
  @IsString()
  productSku: string;

  @IsString()
  productName: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  quantity: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  taxRate?: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountAmount?: number;
}

export class CreatePosTransactionDto {
  @IsUUID()
  terminalId: string;

  @IsString()
  customerName?: string;

  @IsString()
  customerPhone?: string;

  @IsEnum(PosPaymentMethod)
  paymentMethod: PosPaymentMethod;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amountTendered: number;

  @IsArray()
  lines: PosTransactionLineInput[];

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsDateString()
  transactionDate?: string;
}

export class CompletePosTransactionDto {
  @IsString()
  receiptNumber?: string;
}

export class VoidPosTransactionDto {
  @IsString()
  voidReason: string;
}

export interface PosStats {
  totalTerminals: number;
  activeTerminals: number;
  totalTransactions: number;
  completedTransactions: number;
  totalRevenue: number;
  totalTax: number;
  totalDiscount: number;
  byStatus: Record<string, number>;
  byPaymentMethod: Record<string, number>;
  todayRevenue: number;
}

export interface TerminalStats {
  terminalId: string;
  terminalCode: string;
  terminalName: string;
  transactionCount: number;
  totalRevenue: number;
  lastTransactionAt?: Date;
}
