import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const KINDS = ['tds', 'tcs'];

export class CreateSectionDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsIn(KINDS)
  @IsOptional()
  kind?: string;

  @IsString()
  @IsOptional()
  applies_to?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  rate_percent?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  threshold_amount?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  higher_rate_percent?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateSectionDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  applies_to?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  rate_percent?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  threshold_amount?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  higher_rate_percent?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class SectionStatusDto {
  @IsIn(['active', 'inactive'])
  status!: string;
}

export class CreateDeducteeDto {
  @IsString()
  name!: string;

  @IsString()
  @IsOptional()
  pan?: string;

  @IsString()
  @IsOptional()
  tan?: string;

  @IsString()
  @IsOptional()
  deductee_type?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateDeducteeDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  pan?: string;

  @IsString()
  @IsOptional()
  tan?: string;

  @IsString()
  @IsOptional()
  deductee_type?: string;

  @IsIn(['active', 'blocked'])
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateTransactionDto {
  @IsString()
  voucher_no!: string;

  @IsUUID()
  deductee_id!: string;

  @IsUUID()
  section_id!: string;

  @IsString()
  @IsOptional()
  nature_of_payment?: string;

  @IsNumber()
  @Min(0)
  gross_amount!: number;

  @IsDateString()
  @IsOptional()
  paid_on?: string;

  @IsDateString()
  @IsOptional()
  deduct_on?: string;

  @IsBoolean()
  @IsOptional()
  pan_available?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class DepositDeductionDto {
  @IsString()
  challan_no!: string;

  @IsDateString()
  deposited_on!: string;
}

export class IssueCertificateDto {
  @IsUUID()
  deductee_id!: string;

  @IsUUID()
  section_id!: string;

  @IsDateString()
  @IsOptional()
  as_of?: string;

  @IsIn(['16A', '16B'])
  @IsOptional()
  form_type?: string;
}

export class ReconcileDto {
  @IsNumber()
  @Min(0)
  total_deducted!: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChallanDto)
  challans!: ChallanDto[];
}

export class ChallanDto {
  @IsString()
  challan_no!: string;

  @IsNumber()
  @Min(0)
  amount!: number;
}

export class ComputePreviewDto {
  @IsUUID()
  section_id!: string;

  @IsNumber()
  @Min(0)
  gross_amount!: number;

  @IsBoolean()
  @IsOptional()
  pan_available?: boolean;

  @IsNumber()
  @Min(0)
  @IsOptional()
  prior_taxable_amount?: number;
}