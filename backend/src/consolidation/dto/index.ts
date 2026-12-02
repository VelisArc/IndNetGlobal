import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const METHODS = ['full', 'proportionate', 'equity'];
const ENTITY_STATUSES = ['active', 'inactive'];
const ACCOUNT_TYPES = ['asset', 'liability', 'equity', 'revenue', 'expense'];
const RATE_TYPES = ['closing', 'average', 'historical'];
const DOC_TYPES = ['invoice', 'loan', 'service', 'royalty', 'dividend', 'other'];
const IC_STATUSES = ['open', 'matched', 'disputed', 'eliminated'];
const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export class CreateEntityDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsString()
  @IsOptional()
  country?: string;

  @IsString()
  @IsOptional()
  functional_currency?: string;

  @IsUUID()
  @IsOptional()
  parent_id?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  ownership_pct?: number;

  @IsIn(METHODS)
  @IsOptional()
  consolidation_method?: string;

  @IsString()
  @IsOptional()
  fiscal_year_end?: string;

  @IsBoolean()
  @IsOptional()
  is_holding?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateEntityDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  country?: string;

  @IsString()
  @IsOptional()
  functional_currency?: string;

  @IsUUID()
  @IsOptional()
  parent_id?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  ownership_pct?: number;

  @IsIn(METHODS)
  @IsOptional()
  consolidation_method?: string;

  @IsString()
  @IsOptional()
  fiscal_year_end?: string;

  @IsBoolean()
  @IsOptional()
  is_holding?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class EntityStatusDto {
  @IsIn(ENTITY_STATUSES)
  status!: string;
}

export class UpsertFxRateDto {
  @Matches(PERIOD_RE, { message: 'period must be YYYY-MM' })
  period!: string;

  @IsString()
  from_currency!: string;

  @IsString()
  to_currency!: string;

  @IsIn(RATE_TYPES)
  rate_type!: string;

  @IsNumber()
  @Min(0.00000001)
  rate!: number;

  @IsString()
  @IsOptional()
  source?: string;
}

export class CreateTrialBalanceDto {
  @IsUUID()
  entity_id!: string;

  @Matches(PERIOD_RE, { message: 'period must be YYYY-MM' })
  period!: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class TrialBalanceLineDto {
  @IsString()
  account_code!: string;

  @IsString()
  account_name!: string;

  @IsIn(ACCOUNT_TYPES)
  account_type!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  debit?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  credit?: number;
}

export class ReplaceTrialBalanceLinesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TrialBalanceLineDto)
  lines!: TrialBalanceLineDto[];
}

export class TrialBalanceReviewDto {
  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateIntercompanyDto {
  @Matches(PERIOD_RE, { message: 'period must be YYYY-MM' })
  period!: string;

  @IsUUID()
  from_entity_id!: string;

  @IsUUID()
  to_entity_id!: string;

  @IsIn(DOC_TYPES)
  @IsOptional()
  doc_type?: string;

  @IsString()
  reference!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsString()
  currency!: string;

  @IsString()
  @IsOptional()
  description?: string;
}

export class MatchIntercompanyDto {
  @Matches(PERIOD_RE, { message: 'period must be YYYY-MM' })
  @IsOptional()
  period?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  tolerance?: number;
}

export class IntercompanyStatusDto {
  @IsIn(IC_STATUSES)
  status!: string;
}

export class ManualEliminationDto {
  @IsString()
  @IsOptional()
  kind?: string;

  @IsUUID()
  @IsOptional()
  from_entity_id?: string;

  @IsUUID()
  @IsOptional()
  to_entity_id?: string;

  @IsString()
  @IsOptional()
  account_code?: string;

  @IsString()
  @IsOptional()
  account_name?: string;

  @IsIn(ACCOUNT_TYPES)
  @IsOptional()
  account_type?: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsString()
  @IsOptional()
  description?: string;
}

export class RunConsolidationDto {
  @Matches(PERIOD_RE, { message: 'period must be YYYY-MM' })
  period!: string;

  @IsString()
  base_currency!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  tolerance?: number;

  @IsBoolean()
  @IsOptional()
  eliminate_unmatched?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ManualEliminationDto)
  @IsOptional()
  manual_eliminations?: ManualEliminationDto[];
}
