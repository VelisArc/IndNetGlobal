import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsDecimal,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export const GL_ACCOUNT_TYPES = [
  'asset',
  'liability',
  'equity',
  'revenue',
  'expense',
  'cost_of_goods_sold',
] as const;

export const GL_ACCOUNT_STATUSES = ['active', 'inactive', 'deprecated'] as const;

export const JOURNAL_ENTRY_STATUSES = ['draft', 'posted', 'reversed', 'voided'] as const;

export const JOURNAL_ENTRY_SOURCES = [
  'manual',
  'ap_invoice',
  'ar_invoice',
  'payment',
  'adjustment',
  'closing',
  'system',
] as const;

export const LINE_SIDES = ['debit', 'credit'] as const;

export const GL_PERIOD_STATUSES = ['open', 'closing', 'closed', 'locked'] as const;

class CreateGlJournalLineDto {
  @IsUUID()
  accountId!: string;

  @IsInt()
  @Min(1)
  lineNo!: number;

  @IsIn(LINE_SIDES)
  side!: 'debit' | 'credit';

  @IsDecimal()
  @IsPositive()
  amount!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  memo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  trackingCategory?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  trackingValue?: string;

  @IsDateString()
  transactionDate!: string;
}

export class CreateGlAccountDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsIn(GL_ACCOUNT_TYPES)
  accountType!: (typeof GL_ACCOUNT_TYPES)[number];

  @IsOptional()
  @IsIn(['debit', 'credit'])
  normalBalance?: 'debit' | 'credit';

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @IsBoolean()
  isPostingAllowed?: boolean;

  @IsOptional()
  @IsDecimal()
  openingBalance?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currencyCode?: string;
}

export class UpdateGlAccountDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsIn(GL_ACCOUNT_STATUSES)
  status?: (typeof GL_ACCOUNT_STATUSES)[number];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isPostingAllowed?: boolean;
}

export class CreateGlJournalEntryDto {
  @IsDateString()
  entryDate!: string;

  @IsDateString()
  postingDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsIn(JOURNAL_ENTRY_SOURCES)
  source?: (typeof JOURNAL_ENTRY_SOURCES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  sourceDocument?: string;

  @IsOptional()
  @IsUUID()
  sourceDocumentId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateGlJournalLineDto)
  lines!: CreateGlJournalLineDto[];
}

export class PostGlJournalEntryDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}

export class ReverseGlJournalEntryDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class CreateGlPeriodDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  code!: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsOptional()
  @IsIn(GL_PERIOD_STATUSES)
  status?: (typeof GL_PERIOD_STATUSES)[number];

  @IsOptional()
  @IsBoolean()
  isAdjustmentPeriod?: boolean;
}

export class CloseGlPeriodDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class ListGlAccountsQuery {
  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsIn(GL_ACCOUNT_TYPES)
  accountType?: (typeof GL_ACCOUNT_TYPES)[number];

  @IsOptional()
  @IsIn(GL_ACCOUNT_STATUSES)
  status?: (typeof GL_ACCOUNT_STATUSES)[number];

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @IsString()
  @IsIn(['asc', 'desc'])
  sort?: 'asc' | 'desc';

  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class ListGlJournalEntriesQuery {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  @IsIn(['asc', 'desc'])
  sort?: 'asc' | 'desc';

  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class TrialBalanceQuery {
  @IsDateString()
  asOfDate!: string;

  @IsOptional()
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @IsIn(GL_ACCOUNT_TYPES)
  accountType?: (typeof GL_ACCOUNT_TYPES)[number];
}
