import {
  IsArray,
  IsBoolean,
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

const STATUSES = ['draft', 'active', 'diluted', 'terminated', 'liquidated'];
const CONTRIBUTION_TYPES = ['cash', 'asset', 'loan', 'guarantee'];

export class JvStakeDto {
  @IsString()
  partner!: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  percentage!: number;
}

export class CreateVentureDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsString()
  @IsOptional()
  purpose?: string;

  @IsDateString()
  formation_date!: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => JvStakeDto)
  @IsOptional()
  partners?: JvStakeDto[];

  @IsString()
  @IsOptional()
  notes?: string;
}

export class PartnerEntryDto {
  @IsString()
  partner_name!: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  ownership_pct!: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  contribution_amount?: number;

  @IsString()
  @IsOptional()
  partner_type?: string;
}

export class AddPartnerDto {
  @IsString()
  partner_name!: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  ownership_pct!: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  committed_capital?: number;

  @IsBoolean()
  @IsOptional()
  is_operating_partner?: boolean;

  /** Bulk assignment of the full partner roster of a venture. */
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PartnerEntryDto)
  @IsOptional()
  partners?: PartnerEntryDto[];
}

export class ContributeDto {
  @IsString()
  partner_id!: string;

  @IsDateString()
  contributed_on!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsIn(CONTRIBUTION_TYPES)
  type!: string;

  @IsString()
  @IsOptional()
  reference?: string;
}

export class DistributeDto {
  @IsDateString()
  period!: string;

  @IsNumber()
  @Min(0.01)
  distributable_amount!: number;
}

export class DiluteDto {
  @IsNumber()
  @Min(0)
  @Max(99.9999)
  new_investor_pct!: number;

  @IsString()
  @IsOptional()
  new_investor?: string;
}

export class TerminateVentureDto {
  @IsIn(STATUSES)
  status!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export {
  ContributeDto as ContributionDto,
  CreateVentureDto as CreateJointVentureDto,
  DistributeDto as DistributionDto,
  AddPartnerDto as PartnersDto,
};