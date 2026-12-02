import {
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const METHODS = ['cup', 'cost_plus', 'resale_price', 'tnmm', 'profit_split'];

export class CreatePolicyDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsIn(METHODS)
  method!: string;

  @IsString()
  entity_from!: string;

  @IsString()
  entity_to!: string;

  @IsString()
  @IsOptional()
  product?: string;

  @IsString()
  @IsOptional()
  currency?: string;
}

export class ComparableDto {
  @IsNumber()
  value!: number;
}

export class CreateStudyDto {
  @IsString()
  period!: string;

  @IsNumber()
  @Min(0)
  tested_value!: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ComparableDto)
  comparables!: ComparableDto[];
}

export class UpsertProvisionDto {
  @IsString()
  period!: string;

  @IsString()
  @IsOptional()
  entity?: string;

  @IsNumber()
  pretax_income!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  statutory_rate_pct!: number;

  @IsNumber()
  @IsOptional()
  current_tax?: number;

  @IsNumber()
  @IsOptional()
  timing_difference?: number;

  @IsNumber()
  @IsOptional()
  deferred_tax?: number;
}

export class ReconciliationItemDto {
  @IsString()
  category!: string;

  @IsNumber()
  amount!: number;

  @IsString()
  @IsOptional()
  note?: string;
}

export class SetReconciliationDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReconciliationItemDto)
  items!: ReconciliationItemDto[];
}