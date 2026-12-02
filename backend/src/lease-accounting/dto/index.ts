import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  Max,
} from 'class-validator';

const FREQUENCIES = ['monthly', 'quarterly', 'annual'];

export class CreateLeaseDto {
  @IsString()
  code!: string;

  @IsString()
  lessor_name!: string;

  @IsString()
  asset_description!: string;

  @IsDateString()
  start_date!: string;

  @IsDateString()
  end_date!: string;

  @IsNumber()
  @Min(0.01)
  payment_amount!: number;

  @IsIn(FREQUENCIES)
  @IsOptional()
  payment_frequency?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  annual_discount_rate_pct?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  initial_direct_costs?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  restoration_cost?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  fair_value?: number;

  @IsNumber()
  @Min(0)
  @Max(1200)
  @IsOptional()
  useful_life_months?: number;

  @IsBoolean()
  @IsOptional()
  low_value?: boolean;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class RecordPaymentDto {
  @IsString()
  @IsOptional()
  payment_reference?: string;
}

export class RemeasureLeaseDto {
  @IsNumber()
  @Min(0.01)
  @IsOptional()
  payment_amount?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  annual_discount_rate_pct?: number;

  @IsDateString()
  @IsOptional()
  end_date?: string;
}

export class TerminateLeaseDto {
  @IsString()
  @IsOptional()
  notes?: string;
}
