import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsNumber,
  IsDateString,
  MaxLength,
  Min,
  IsEmail,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentType, PaymentMethod, PaymentStatus } from '../entities/payment.entity';

export class CreatePaymentDto {
  @IsEnum(PaymentType)
  type: PaymentType;

  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @IsDateString()
  payment_date: string;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string = 'USD';

  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  amount: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Type(() => Number)
  exchange_rate?: number = 1;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  fee_amount?: number = 0;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  memo?: string;

  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  customer_name?: string;

  @IsOptional()
  @IsUUID()
  vendor_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  vendor_name?: string;

  @IsOptional()
  @IsUUID()
  invoice_id?: string;

  @IsOptional()
  @IsUUID()
  bank_account_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  check_number?: string;

  @IsOptional()
  @IsDateString()
  check_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  transaction_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  authorization_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  gateway_reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  gateway_name?: string;
}

export class UpdatePaymentDto {
  @IsOptional()
  @IsDateString()
  payment_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Type(() => Number)
  exchange_rate?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  fee_amount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  memo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  check_number?: string;

  @IsOptional()
  @IsDateString()
  check_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  transaction_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  authorization_code?: string;
}

export class PaymentQueryDto {
  @IsOptional()
  @IsEnum(PaymentType)
  type?: PaymentType;

  @IsOptional()
  @IsEnum(PaymentMethod)
  method?: PaymentMethod;

  @IsOptional()
  @IsEnum(PaymentStatus)
  status?: PaymentStatus;

  @IsOptional()
  @IsDateString()
  start_date?: string;

  @IsOptional()
  @IsDateString()
  end_date?: string;

  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsUUID()
  vendor_id?: string;

  @IsOptional()
  @IsUUID()
  invoice_id?: string;

  @IsOptional()
  @IsUUID()
  bank_account_id?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  limit?: number = 50;
}

export class ProcessPaymentDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  transaction_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  authorization_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  gateway_reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  gateway_name?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  fee_amount?: number;
}

export class RefundPaymentDto {
  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  amount: number;

  @IsString()
  @MaxLength(500)
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  refund_transaction_id?: string;
}

export class CancelPaymentDto {
  @IsString()
  @MaxLength(500)
  cancellation_reason: string;
}