import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsNumber,
  IsDateString,
  IsArray,
  ValidateNested,
  Min,
  MaxLength,
  ArrayMinSize,
  IsBoolean,
  IsEmail,
} from 'class-validator';
import { Type } from 'class-transformer';
import { InvoiceType, InvoiceStatus, InvoiceBillingType } from '../entities/invoice.entity';

export class CreateInvoiceLineDto {
  @IsString()
  @MaxLength(255)
  description: string;

  @IsOptional()
  @IsString()
  detailed_description?: string;

  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  quantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  unit_of_measure?: string;

  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  unit_price: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  discount_percent?: number = 0;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  discount_amount?: number = 0;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  tax_percent?: number = 0;

  @IsOptional()
  @IsUUID()
  product_id?: string;

  @IsOptional()
  @IsUUID()
  tax_rate_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  account_code?: string;

  @IsOptional()
  @IsUUID()
  project_id?: string;

  @IsOptional()
  @IsUUID()
  cost_center_id?: string;
}

export class CreateInvoiceDto {
  @IsEnum(InvoiceType)
  type: InvoiceType;

  @IsOptional()
  @IsEnum(InvoiceBillingType)
  billing_type?: InvoiceBillingType = InvoiceBillingType.FIXED;

  @IsDateString()
  issue_date: string;

  @IsDateString()
  due_date: string;

  @IsOptional()
  @IsDateString()
  delivery_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string = 'USD';

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Type(() => Number)
  exchange_rate?: number = 1;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  discount_percent?: number = 0;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  shipping_amount?: number = 0;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  terms_and_conditions?: string;

  @IsOptional()
  @IsString()
  internal_notes?: string;

  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  customer_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  customer_address?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(100)
  customer_email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  customer_tax_id?: string;

  @IsOptional()
  @IsUUID()
  vendor_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  vendor_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  vendor_address?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(100)
  vendor_email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  vendor_tax_id?: string;

  @IsOptional()
  @IsUUID()
  purchase_order_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  purchase_order_number?: string;

  @IsOptional()
  @IsUUID()
  sales_order_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  sales_order_number?: string;

  @IsOptional()
  @IsUUID()
  project_id?: string;

  @IsOptional()
  @IsUUID()
  contract_id?: string;

  @IsOptional()
  @IsUUID()
  recurring_template_id?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateInvoiceLineDto)
  lines: CreateInvoiceLineDto[];
}

export class UpdateInvoiceDto {
  @IsOptional()
  @IsDateString()
  issue_date?: string;

  @IsOptional()
  @IsDateString()
  due_date?: string;

  @IsOptional()
  @IsDateString()
  delivery_date?: string;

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
  discount_percent?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  shipping_amount?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  terms_and_conditions?: string;

  @IsOptional()
  @IsString()
  internal_notes?: string;

  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  customer_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  customer_address?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(100)
  customer_email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  customer_tax_id?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateInvoiceLineDto)
  lines?: CreateInvoiceLineDto[];
}

export class InvoiceQueryDto {
  @IsOptional()
  @IsEnum(InvoiceType)
  type?: InvoiceType;

  @IsOptional()
  @IsEnum(InvoiceStatus)
  status?: InvoiceStatus;

  @IsOptional()
  @IsDateString()
  start_date?: string;

  @IsOptional()
  @IsDateString()
  end_date?: string;

  @IsOptional()
  @IsDateString()
  due_start_date?: string;

  @IsOptional()
  @IsDateString()
  due_end_date?: string;

  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsUUID()
  vendor_id?: string;

  @IsOptional()
  @IsUUID()
  project_id?: string;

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

export class ApproveInvoiceDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  approval_notes?: string;
}

export class SendInvoiceDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @IsEmail({}, { each: true })
  additional_recipients?: string[];

  @IsOptional()
  @IsString()
  message?: string;
}

export class CancelInvoiceDto {
  @IsString()
  @MaxLength(500)
  cancellation_reason: string;
}