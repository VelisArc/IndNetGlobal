import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

const RISK_RATINGS = ['low', 'medium', 'high', 'prohibited'];
const DISPOSITIONS = ['open', 'escalated', 'cleared', 'false_positive'];

export class CreateCustomerDto {
  @IsString()
  customer_ref!: string;

  @IsString()
  legal_name!: string;

  @IsString()
  @IsOptional()
  country?: string;

  @IsString()
  @IsOptional()
  customer_type?: string;

  @IsInt()
  @Min(0)
  @Max(100)
  @IsOptional()
  country_risk?: number;

  @IsInt()
  @Min(0)
  @Max(100)
  @IsOptional()
  product_risk?: number;

  @IsInt()
  @Min(0)
  @Max(100)
  @IsOptional()
  volume_risk?: number;

  @IsBoolean()
  @IsOptional()
  pep?: boolean;

  @IsBoolean()
  @IsOptional()
  adverse_media?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateSanctionsEntryDto {
  @IsString()
  list_name!: string;

  @IsString()
  entity_name!: string;

  @IsString()
  @IsOptional()
  entity_type?: string;

  @IsString()
  @IsOptional()
  country?: string;
}

export class ScreenSubjectDto {
  @IsString()
  subject_name!: string;

  @IsString()
  @IsOptional()
  country?: string;

  @IsString()
  @IsOptional()
  customer_id?: string;
}

export class DispositionHitDto {
  @IsIn(DISPOSITIONS)
  disposition!: string;

  @IsString()
  @IsOptional()
  note?: string;
}

export class CreateSarDto {
  @IsString()
  reason!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  amount?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  customer_id?: string;

  @IsString()
  @IsOptional()
  case_id?: string;
}

export class ListQueryDto {
  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  riskRating?: string;
}

export const AML_RISK_RATINGS = RISK_RATINGS;