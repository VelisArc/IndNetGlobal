import {
  IsArray,
  IsDateString,
  IsDecimal,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export const JOB_STATUSES = ['draft', 'open', 'paused', 'closed', 'filled'] as const;
export const JOB_TYPES = ['full_time', 'part_time', 'contract', 'internship', 'freelance'] as const;
export const CANDIDATE_STATUSES = ['applied', 'screening', 'interviewing', 'offer', 'hired', 'rejected', 'withdrawn'] as const;
export const APPLICATION_STATUSES = ['submitted', 'under_review', 'shortlisted', 'interviewing', 'offered', 'hired', 'rejected'] as const;
export const INTERVIEW_STAGES = ['phone_screen', 'technical', 'manager', 'final', 'offer_discussion'] as const;
export const INTERVIEW_OUTCOMES = ['pass', 'fail', 'hold', 'pending'] as const;
export const OFFER_STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'withdrawn', 'expired'] as const;

export class CreateJobDto {
  @IsString()
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  requirements?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  responsibilities?: string;

  @IsOptional()
  @IsIn(JOB_TYPES)
  jobType?: (typeof JOB_TYPES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(40)
  employmentType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  department?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  remotePolicy?: string;

  @IsOptional()
  @IsDecimal()
  @IsPositive()
  salaryMin?: string;

  @IsOptional()
  @IsDecimal()
  @IsPositive()
  salaryMax?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currencyCode?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  openingsCount?: number;

  @IsOptional()
  @IsDateString()
  openDate?: string;

  @IsOptional()
  @IsDateString()
  closeDate?: string;

  @IsOptional()
  @IsUUID()
  hiringManagerId?: string;

  @IsOptional()
  @IsUUID()
  recruiterId?: string;
}

export class UpdateJobDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsIn(JOB_STATUSES)
  status?: (typeof JOB_STATUSES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  department?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string;

  @IsOptional()
  @IsDecimal()
  @IsPositive()
  salaryMin?: string;

  @IsOptional()
  @IsDecimal()
  @IsPositive()
  salaryMax?: string;

  @IsOptional()
  @IsDateString()
  closeDate?: string;
}

export class CreateCandidateDto {
  @IsString()
  @MaxLength(200)
  fullName!: string;

  @IsString()
  @MaxLength(320)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  headline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  summary?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  resumeUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  linkedinUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  currentEmployer?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  currentTitle?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  yearsExperience?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  noticePeriodDays?: number;

  @IsOptional()
  @IsDecimal()
  @IsPositive()
  expectedCtc?: string;

  @IsOptional()
  @IsDecimal()
  @IsPositive()
  currentCtc?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currencyCode?: string;

  @IsOptional()
  @IsArray()
  skills?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(80)
  source?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  referredBy?: string;
}

export class UpdateCandidateDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  fullName?: string;

  @IsOptional()
  @IsIn(CANDIDATE_STATUSES)
  status?: (typeof CANDIDATE_STATUSES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  currentEmployer?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  currentTitle?: string;
}

export class CreateApplicationDto {
  @IsUUID()
  jobId!: string;

  @IsUUID()
  candidateId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  coverLetter?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  resumeUrl?: string;
}

export class UpdateApplicationStatusDto {
  @IsIn(APPLICATION_STATUSES)
  status!: (typeof APPLICATION_STATUSES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  screeningNotes?: string;

  @IsOptional()
  @IsUUID()
  screenedBy?: string;
}

export class CreateInterviewDto {
  @IsUUID()
  applicationId!: string;

  @IsUUID()
  candidateId!: string;

  @IsUUID()
  jobId!: string;

  @IsIn(INTERVIEW_STAGES)
  stage!: (typeof INTERVIEW_STAGES)[number];

  @IsDateString()
  scheduledAt!: string;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(480)
  durationMinutes?: number;

  @IsUUID()
  interviewerId!: string;

  @IsString()
  @MaxLength(200)
  interviewerName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  meetingUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  agenda?: string;
}

export class UpdateInterviewOutcomeDto {
  @IsIn(INTERVIEW_OUTCOMES)
  outcome!: (typeof INTERVIEW_OUTCOMES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(40)
  recommendation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  feedback?: string;
}

export class CreateOfferDto {
  @IsUUID()
  applicationId!: string;

  @IsDecimal()
  @IsPositive()
  offeredCtc!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currencyCode?: string;

  @IsOptional()
  @IsDecimal()
  variablePay?: string;

  @IsOptional()
  @IsDecimal()
  signingBonus?: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  expiryDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  terms?: string;
}

export class UpdateOfferStatusDto {
  @IsIn(OFFER_STATUSES)
  status!: (typeof OFFER_STATUSES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  responseNote?: string;
}

export class ListJobsQuery {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  @IsIn(['asc', 'desc'])
  sort?: 'asc' | 'desc';

  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class ListCandidatesQuery {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  @IsIn(['asc', 'desc'])
  sort?: 'asc' | 'desc';

  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class RecruitmentStatsQuery {
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;
}
