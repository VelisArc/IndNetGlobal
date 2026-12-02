import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsDecimal,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export type RequisitionStatus =
  | 'draft'
  | 'open'
  | 'on_hold'
  | 'closed'
  | 'cancelled';
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern' | 'apprentice';
export type CandidateStatus = 'active' | 'hired' | 'rejected' | 'withdrawn' | 'blacklisted';
export type ApplicationStage =
  | 'applied'
  | 'screen'
  | 'assess'
  | 'interview'
  | 'offer'
  | 'hired'
  | 'rejected'
  | 'withdrawn';
export type InterviewType = 'phone' | 'technical' | 'behavioural' | 'panel' | 'onsite';
export type InterviewStatus = 'scheduled' | 'completed' | 'cancelled' | 'no_show';
export type Recommendation =
  | 'strong_hire'
  | 'hire'
  | 'no_hire'
  | 'strong_no_hire';
export type OfferStatus =
  | 'draft'
  | 'approved'
  | 'sent'
  | 'accepted'
  | 'declined'
  | 'withdrawn';

const REQUISITION_STATUSES: RequisitionStatus[] = [
  'draft', 'open', 'on_hold', 'closed', 'cancelled',
];
const EMPLOYMENT_TYPES: EmploymentType[] = ['full_time', 'part_time', 'contract', 'intern', 'apprentice'];
const CANDIDATE_STATUSES: CandidateStatus[] = ['active', 'hired', 'rejected', 'withdrawn', 'blacklisted'];
const APPLICATION_STAGES: ApplicationStage[] = ['applied', 'screen', 'assess', 'interview', 'offer', 'hired', 'rejected', 'withdrawn'];
const INTERVIEW_TYPES: InterviewType[] = ['phone', 'technical', 'behavioural', 'panel', 'onsite'];
const INTERVIEW_STATUSES: InterviewStatus[] = ['scheduled', 'completed', 'cancelled', 'no_show'];
const RECOMMENDATIONS: Recommendation[] = ['strong_hire', 'hire', 'no_hire', 'strong_no_hire'];
const OFFER_STATUSES: OfferStatus[] = ['draft', 'approved', 'sent', 'accepted', 'declined', 'withdrawn'];

export class ScoreComponentDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  score!: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  weight?: number;
}

export class CreateRequisitionDto {
  @IsString()
  code!: string;

  @IsString()
  title!: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsEnum(EMPLOYMENT_TYPES)
  @IsOptional()
  employment_type?: EmploymentType;

  @IsInt()
  @Min(1)
  @IsOptional()
  openings?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  budget_min?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  budget_max?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  hiring_manager?: string;

  @IsDateString()
  @IsOptional()
  target_date?: string;

  @IsEnum(REQUISITION_STATUSES)
  @IsOptional()
  status?: RequisitionStatus;

  @IsUUID()
  @IsOptional()
  onboarding_course_id?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateRequisitionDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsEnum(EMPLOYMENT_TYPES)
  @IsOptional()
  employment_type?: EmploymentType;

  @IsInt()
  @Min(1)
  @IsOptional()
  openings?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  budget_min?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  budget_max?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  hiring_manager?: string;

  @IsDateString()
  @IsOptional()
  target_date?: string;

  @IsEnum(REQUISITION_STATUSES)
  @IsOptional()
  status?: RequisitionStatus;

  @IsUUID()
  @IsOptional()
  onboarding_course_id?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class RequisitionStatusDto {
  @IsEnum(REQUISITION_STATUSES)
  status!: RequisitionStatus;
}

export class CreateCandidateDto {
  @IsString()
  ref!: string;

  @IsString()
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  source?: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsString()
  @IsOptional()
  current_employer?: string;

  @IsString()
  @IsOptional()
  current_title?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  expected_salary?: number;

  @IsString()
  @IsOptional()
  tags?: string;

  @IsEnum(CANDIDATE_STATUSES)
  @IsOptional()
  status?: CandidateStatus;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CandidateStatusDto {
  @IsEnum(CANDIDATE_STATUSES)
  status!: CandidateStatus;
}

export class CreateApplicationDto {
  @IsUUID()
  requisition_id!: string;

  @IsUUID()
  candidate_id!: string;

  @IsEnum(APPLICATION_STAGES)
  @IsOptional()
  stage?: ApplicationStage;

  @IsString()
  @IsOptional()
  source?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  rating?: number;

  @IsString()
  @IsOptional()
  cover_note?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ApplicationStageDto {
  @IsEnum(APPLICATION_STAGES)
  stage!: ApplicationStage;
}

export class ApplicationRatingDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  rating!: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateInterviewDto {
  @IsUUID()
  application_id!: string;

  @IsInt()
  @Min(1)
  round!: number;

  @IsEnum(INTERVIEW_TYPES)
  type!: InterviewType;

  @IsDateString()
  scheduled_at!: string;

  @IsString()
  @IsOptional()
  interviewer?: string;

  @IsEnum(INTERVIEW_STATUSES)
  @IsOptional()
  status?: InterviewStatus;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  score?: number;

  @IsEnum(RECOMMENDATIONS)
  @IsOptional()
  recommendation?: Recommendation;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class InterviewScoreDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  score!: number;

  @IsEnum(RECOMMENDATIONS)
  @IsOptional()
  recommendation?: Recommendation;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateOfferDto {
  @IsUUID()
  application_id!: string;

  @IsNumber()
  @Min(0)
  salary!: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsDateString()
  @IsOptional()
  joining_date?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class OfferStatusDto {
  @IsEnum(OFFER_STATUSES)
  status!: OfferStatus;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class HealthCheckDto {
  @IsString()
  requisition_id!: string;
}
