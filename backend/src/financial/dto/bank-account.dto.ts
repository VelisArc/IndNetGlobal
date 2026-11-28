import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsNumber,
  IsBoolean,
  IsDateString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { BankAccountType, BankAccountStatus } from '../entities/bank-account.entity';

export class CreateBankAccountDto {
  @IsString()
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  account_number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  routing_number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  iban?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  swift_bic?: string;

  @IsEnum(BankAccountType)
  type: BankAccountType;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bank_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  bank_address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string = 'USD';

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  opening_balance?: number = 0;

  @IsOptional()
  @IsDateString()
  opening_balance_date?: string;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean = false;

  @IsOptional()
  @IsBoolean()
  allow_payments?: boolean = true;

  @IsOptional()
  @IsBoolean()
  allow_receipts?: boolean = true;

  @IsOptional()
  @IsBoolean()
  enable_bank_feed?: boolean = false;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bank_feed_provider?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  bank_feed_credentials?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsUUID()
  gl_account_id?: string;

  @IsOptional()
  @IsUUID()
  credit_card_gl_account_id?: string;
}

export class UpdateBankAccountDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bank_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  bank_address?: string;

  @IsOptional()
  @IsEnum(BankAccountStatus)
  status?: BankAccountStatus;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;

  @IsOptional()
  @IsBoolean()
  allow_payments?: boolean;

  @IsOptional()
  @IsBoolean()
  allow_receipts?: boolean;

  @IsOptional()
  @IsBoolean()
  enable_bank_feed?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bank_feed_provider?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  bank_feed_credentials?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsUUID()
  gl_account_id?: string;

  @IsOptional()
  @IsUUID()
  credit_card_gl_account_id?: string;
}

export class BankAccountQueryDto {
  @IsOptional()
  @IsEnum(BankAccountType)
  type?: BankAccountType;

  @IsOptional()
  @IsEnum(BankAccountStatus)
  status?: BankAccountStatus;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;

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
