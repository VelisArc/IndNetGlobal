import {
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const BASES = ['net_sales', 'gross_sales', 'units', 'fixed'];

export class RoyaltyTierDto {
  @IsInt()
  @Min(0)
  from_units!: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  to_units?: number | null;

  @IsNumber()
  @Min(0)
  @Max(100)
  rate_pct!: number;
}

export class CreateRoyaltyContractDto {
  @IsString()
  code!: string;

  @IsString()
  licensor_name!: string;

  @IsString()
  licensee_name!: string;

  @IsString()
  ip_description!: string;

  @IsIn(BASES)
  basis!: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  rate_pct?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  fixed_fee?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  minimum_annual_guarantee?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  advance_amount?: number;

  @IsString()
  start_date!: string;

  @IsString()
  end_date!: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RoyaltyTierDto)
  @IsOptional()
  tiers?: RoyaltyTierDto[];

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateStatementDto {
  @IsString()
  period!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  gross_sales?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  returns?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  allowances?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  units?: number;
}

export class TerminateRoyaltyDto {
  @IsString()
  @IsOptional()
  notes?: string;
}