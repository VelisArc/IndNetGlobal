import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateProductDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsNumber()
  @Min(0)
  min_principal!: number;

  @IsNumber()
  @Min(0)
  max_principal!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  annual_rate_pct!: number;

  @IsNumber()
  @Min(1)
  @Max(600)
  @IsOptional()
  min_tenure_months?: number;

  @IsNumber()
  @Min(1)
  @Max(600)
  @IsOptional()
  max_tenure_months?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  processing_fee_pct?: number;
}

export class CreateApplicationDto {
  @IsString()
  code!: string;

  @IsString()
  product_id!: string;

  @IsString()
  borrower_name!: string;

  @IsNumber()
  @Min(0.01)
  principal!: number;

  @IsNumber()
  @Min(1)
  @Max(600)
  tenure_months!: number;

  @IsString()
  @IsOptional()
  purpose?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ApproveApplicationDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  annual_rate_pct?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class DisburseDto {
  @IsDateString()
  @IsOptional()
  disbursed_date?: string;

  @IsString()
  @IsOptional()
  currency?: string;
}

export class RecordRepaymentDto {
  @IsNumber()
  @Min(0)
  @IsOptional()
  amount?: number;

  @IsDateString()
  @IsOptional()
  paid_date?: string;
}

export class PayoffDto {
  @IsDateString()
  @IsOptional()
  as_of?: string;
}