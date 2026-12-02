import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

// Profile DTOs
export class CreateDiversityProfileDto {
  @IsString()
  supplier_name: string;

  @IsOptional()
  @IsString()
  supplier_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  supplier_code?: string;

  @IsArray()
  @IsEnum(['minority_owned', 'women_owned', 'veteran_owned', 'disabled_owned', 'lgbtq_owned', 'tribal_owned', 'small_business', 'micro_business', 'socially_disadvantaged', 'student_owned'], { each: true })
  categories: string[];

  @IsString()
  ownership_percentage: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  region?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  evidence_reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class UpdateDiversityProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(240)
  supplier_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  supplier_code?: string;

  @IsOptional()
  @IsArray()
  @IsEnum(['minority_owned', 'women_owned', 'veteran_owned', 'disabled_owned', 'lgbtq_owned', 'tribal_owned', 'small_business', 'micro_business', 'socially_disadvantaged', 'student_owned'], { each: true })
  categories?: string[];

  @IsOptional()
  @IsString()
  ownership_percentage?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  region?: string;

  @IsOptional()
  @IsString()
  certification_expires_on?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  evidence_reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsEnum(['active', 'inactive', 'suspended'])
  status?: string;
}

export class VerifyProfileDto {
  @IsEnum(['verified', 'rejected', 'expired', 'pending'])
  status: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  evidence_reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

// Certification DTOs
export class AddCertificationDto {
  @IsString()
  profile_id: string;

  @IsEnum(['minority_business_enterprise', 'women_business_enterprise', 'veteran_business_enterprise', 'disabled_business_enterprise', 'small_business_enterprise', 'small_disadvantaged_business', 'tribal_business', 'lgbtq_business', 'green_business', 'local_content', 'custom'])
  certification_type: string;

  @IsString()
  @MaxLength(40)
  certificate_number: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  issuing_body?: string;

  @IsString()
  issue_date: string;

  @IsString()
  expiry_date: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  document_url?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  scope?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class VerifyCertificationDto {
  @IsEnum(['verified', 'rejected', 'expired'])
  status: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

// Goal DTOs
export class CreateGoalDto {
  @IsString()
  period_key: string;

  @IsEnum(['annual', 'quarterly', 'monthly'])
  period_type: string;

  @IsString()
  category: string;

  @IsString()
  target_percentage: number;

  @IsOptional()
  @IsString()
  target_amount?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateGoalDto {
  @IsOptional()
  @IsEnum(['annual', 'quarterly', 'monthly'])
  period_type?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  target_percentage?: number;

  @IsOptional()
  @IsString()
  target_amount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class SetGoalStatusDto {
  @IsEnum(['active', 'closed', 'draft', 'achieved', 'at_risk', 'missed'])
  status: string;
}

// Assessment DTOs
export class CreateAssessmentDto {
  @IsString()
  profile_id: string;

  @IsOptional()
  @IsDateString()
  assessment_date?: string;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => WeightConfig)
  weights?: WeightConfig[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class WeightConfig {
  @IsString()
  dimension: string;

  @IsString()
  weight: number;
}

// Tender Requirement DTOs
export class CreateTenderRequirementDto {
  @IsString()
  requirement_name: string;

  @IsOptional()
  @IsString()
  rfx_id?: string;

  @IsOptional()
  @IsString()
  min_participation_percentage?: number;

  @IsOptional()
  @IsString()
  target_award_percentage?: number;

  @IsOptional()
  @IsBoolean()
  enforce_on_award?: boolean;

  @IsOptional()
  @IsArray()
  invited_supplier_ids?: string[];

  @IsOptional()
  @IsArray()
  diverse_participant_ids?: string[];

  @IsOptional()
  @IsArray()
  diverse_awarded_ids?: string[];
}

export class UpdateTenderRequirementDto {
  @IsOptional()
  @IsString()
  requirement_name?: string;

  @IsOptional()
  @IsString()
  min_participation_percentage?: number;

  @IsOptional()
  @IsString()
  target_award_percentage?: number;

  @IsOptional()
  @IsBoolean()
  enforce_on_award?: boolean;

  @IsOptional()
  @IsArray()
  invited_supplier_ids?: string[];

  @IsOptional()
  @IsArray()
  diverse_participant_ids?: string[];

  @IsOptional()
  @IsArray()
  diverse_awarded_ids?: string[];
}

export class SetTenderStatusDto {
  @IsEnum(['draft', 'active', 'waived', 'closed'])
  status: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

// Bulk Operations
export class BulkVerifyProfilesDto {
  @IsArray()
  profile_ids: string[];

  @IsEnum(['verified', 'rejected', 'expired'])
  status: string;

  @IsOptional()
  @IsString()
  evidence_reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class BulkExportDto {
  @IsOptional()
  @IsArray()
  categories?: string[];

  @IsOptional()
  @IsEnum(['active', 'inactive', 'suspended'])
  status?: string;

  @IsOptional()
  @IsEnum(['pending', 'verified', 'rejected', 'expired'])
  verification_status?: string;
}

// Program Configuration DTOs
export class UpdateProgramConfigDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  program_name?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsString()
  fiscal_year_start_month?: number;

  @IsOptional()
  @IsString()
  certification_expiry_warning_days?: number;

  @IsOptional()
  @IsString()
  goal_alert_threshold_pct?: number;

  @IsOptional()
  @IsArray()
  categories?: string[];
}