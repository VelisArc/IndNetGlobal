import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const PROGRAM_TYPES = [
  'research',
  'development',
  'innovation',
  'community',
  'infrastructure',
  'other',
];
const APPLICATION_STATUSES = [
  'draft',
  'submitted',
  'under_review',
  'awarded',
  'rejected',
  'withdrawn',
];
const AWARD_STATUSES = [
  'active',
  'on_hold',
  'completed',
  'terminated',
  'clawed_back',
];
const MILESTONE_STATUSES = ['pending', 'submitted', 'accepted', 'rejected', 'overdue'];
const COMPLIANCE_STATUSES = ['pending', 'submitted', 'accepted', 'overdue', 'waived'];

export class CreateProgramDto {
  @IsString()
  code!: string;

  @IsString()
  title!: string;

  @IsString()
  @IsOptional()
  type?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  funder?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  total_budget?: number;

  @IsString()
  @IsOptional()
  owner?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateProgramDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  type?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  funder?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  total_budget?: number;

  @IsString()
  @IsOptional()
  owner?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ProgramStatusDto {
  @IsIn(['open', 'closed', 'archived'])
  status!: string;

  @IsString()
  @IsOptional()
  reason?: string;
}

export class CreateApplicationDto {
  @IsUUID()
  program_id!: string;

  @IsString()
  applicant_name!: string;

  @IsString()
  applicant_email!: string;

  @IsString()
  applicant_ref!: string;

  @IsString()
  @IsOptional()
  proposal_title?: string;

  @IsString()
  @IsOptional()
  proposal_summary?: string;

  @IsNumber()
  @Min(0)
  requested_amount!: number;
}

export class UpdateApplicationDto {
  @IsString()
  @IsOptional()
  applicant_name?: string;

  @IsString()
  @IsOptional()
  applicant_email?: string;

  @IsString()
  @IsOptional()
  applicant_ref?: string;

  @IsString()
  @IsOptional()
  proposal_title?: string;

  @IsString()
  @IsOptional()
  proposal_summary?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  requested_amount?: number;
}

export class ApplicationStatusDto {
  @IsIn(APPLICATION_STATUSES)
  status!: string;

  @IsString()
  @IsOptional()
  decision_reason?: string;

  @IsString()
  @IsOptional()
  reviewer?: string;
}

export class CreateAwardDto {
  @IsUUID()
  application_id!: string;

  @IsNumber()
  @Min(0)
  awarded_amount!: number;

  @IsDateString()
  @IsOptional()
  start_date?: string;

  @IsDateString()
  @IsOptional()
  end_date?: string;

  @IsDateString()
  @IsOptional()
  close_out_due?: string;

  @IsString()
  @IsOptional()
  reporting_cadence?: string;

  @IsString()
  @IsOptional()
  grant_manager?: string;

  @IsString()
  @IsOptional()
  terms_conditions?: string;
}

export class AwardStatusDto {
  @IsIn(AWARD_STATUSES)
  status!: string;

  @IsString()
  @IsOptional()
  termination_reason?: string;

  @IsString()
  @IsOptional()
  grant_manager?: string;
}

export class CreateMilestoneDto {
  @IsUUID()
  award_id!: string;

  @IsString()
  title!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class MilestoneStatusDto {
  @IsIn(MILESTONE_STATUSES)
  status!: string;

  @IsString()
  @IsOptional()
  reviewer?: string;

  @IsString()
  @IsOptional()
  outcome_notes?: string;

  @IsString()
  @IsOptional()
  submitted_at?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  amount?: number;
}

export class CreateComplianceDto {
  @IsUUID()
  award_id!: string;

  @IsString()
  obligation_title!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsNumber()
  @Min(1)
  @IsOptional()
  reminder_days?: number;
}

export class ComplianceStatusDto {
  @IsIn(COMPLIANCE_STATUSES)
  status!: string;

  @IsString()
  @IsOptional()
  evidence_ref?: string;

  @IsString()
  @IsOptional()
  reviewer?: string;

  @IsString()
  @IsOptional()
  waiver_reason?: string;
}

export class DisbursementDto {
  @IsNumber()
  @Min(0)
  amount!: number;

  @IsString()
  @IsOptional()
  reference?: string;
}

export class DisbursementScheduleInput {
  @IsString()
  title!: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsString()
  @IsOptional()
  status?: string;
}

export class DisbursementScheduleDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DisbursementScheduleInput)
  milestones!: DisbursementScheduleInput[];
}
