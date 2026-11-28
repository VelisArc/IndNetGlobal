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
} from 'class-validator';
import { Type } from 'class-transformer';
import { JournalEntryStatus, JournalEntryType } from '../entities/journal-entry.entity';
import { TransactionType } from '../entities/financial-transaction.entity';

export class CreateJournalEntryLineDto {
  @IsUUID()
  account_id: string;

  @IsEnum(TransactionType)
  type: TransactionType;

  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  amount: number;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string = 'USD';

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Type(() => Number)
  exchange_rate?: number = 1;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUUID()
  cost_center_id?: string;

  @IsOptional()
  @IsUUID()
  project_id?: string;

  @IsOptional()
  @IsString()
  dimension1?: string;

  @IsOptional()
  @IsString()
  dimension2?: string;
}

export class CreateJournalEntryDto {
  @IsDateString()
  entry_date: string;

  @IsOptional()
  @IsDateString()
  posting_date?: string;

  @IsOptional()
  @IsEnum(JournalEntryType)
  type?: JournalEntryType = JournalEntryType.STANDARD;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  memo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string = 'USD';

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Type(() => Number)
  exchange_rate?: number = 1;

  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => CreateJournalEntryLineDto)
  lines: CreateJournalEntryLineDto[];
}

export class UpdateJournalEntryDto {
  @IsOptional()
  @IsDateString()
  entry_date?: string;

  @IsOptional()
  @IsDateString()
  posting_date?: string;

  @IsOptional()
  @IsEnum(JournalEntryType)
  type?: JournalEntryType;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  memo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Type(() => Number)
  exchange_rate?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateJournalEntryLineDto)
  lines?: CreateJournalEntryLineDto[];
}

export class JournalEntryQueryDto {
  @IsOptional()
  @IsEnum(JournalEntryStatus)
  status?: JournalEntryStatus;

  @IsOptional()
  @IsEnum(JournalEntryType)
  type?: JournalEntryType;

  @IsOptional()
  @IsDateString()
  start_date?: string;

  @IsOptional()
  @IsDateString()
  end_date?: string;

  @IsOptional()
  @IsUUID()
  created_by_id?: string;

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

export class PostJournalEntryDto {
  @IsOptional()
  @IsDateString()
  posting_date?: string;
}

export class ReverseJournalEntryDto {
  @IsDateString()
  reversal_date: string;

  @IsString()
  @MaxLength(500)
  reversal_reason: string;

  @IsOptional()
  @IsEnum(JournalEntryType)
  reversing_entry_type?: JournalEntryType = JournalEntryType.REVERSING;
}
