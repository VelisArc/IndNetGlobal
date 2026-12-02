import {
  IsArray,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateRegionDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  target_revenue?: number;

  @IsString()
  @IsOptional()
  currency?: string;
}

export class CreateFranchiseeDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsString()
  @IsOptional()
  region_id?: string;

  @IsString()
  @IsOptional()
  territory?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  initial_fee?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  royalty_rate_pct!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  marketing_pct?: number;

  @IsDateString()
  signed_date!: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateFranchiseeDto {
  @IsString()
  @IsOptional()
  territory?: string;

  @IsIn(['active', 'suspended', 'terminated'])
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class AssessRoyaltyDto {
  @IsString()
  franchisee_id!: string;

  @IsString()
  period!: string;

  @IsNumber()
  @Min(0)
  gross_sales!: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  other_fees?: number;
}

class ComplianceAreaDto {
  @IsString()
  area!: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  score!: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  weight?: number;
}

export class RecordComplianceDto {
  @IsString()
  franchisee_id!: string;

  @IsDateString()
  reviewed_date!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ComplianceAreaDto)
  checks!: ComplianceAreaDto[];
}