import {
  IsString,
  IsOptional,
  IsNumber,
  IsInt,
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  Min,
  Max,
  IsArray,
} from 'class-validator';

const PLAN_STATUSES = ['draft', 'active', 'closed', 'archived'];
const PLAN_TYPES = ['performance_bonus', 'signing_bonus', 'retention_bonus', 'referral_bonus', 'profit_sharing'];
const BENEFIT_TYPES = ['health_insurance', 'life_insurance', 'dental', 'vision', 'provident_fund', 'gratuity', 'meal_allowance', 'transport_allowance', 'other'];
const CONTRIBUTION_MODELS = ['employer_paid', 'employee_paid', 'shared'];
const ENROLLMENT_STATUSES = ['active', 'opted_out', 'suspended', 'terminated'];
const WINDOW_STATUSES = ['draft', 'open', 'closed'];
const AWARD_STATUSES = ['proposed', 'approved', 'paid', 'rejected'];

/* ---------- Pay Grade ---------- */

export class CreatePayGradeDto {
  @IsString()
  @IsNotEmpty()
  grade_code!: string;

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsNumber()
  @Min(0)
  min_salary!: number;

  @IsNumber()
  @Min(0)
  mid_salary!: number;

  @IsNumber()
  @Min(0)
  max_salary!: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  pay_frequency?: string;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdatePayGradeDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  min_salary?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  mid_salary?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  max_salary?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  pay_frequency?: string;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

/* ---------- Compensation Plan ---------- */

export class CreateCompensationPlanDto {
  @IsString()
  @IsNotEmpty()
  plan_code!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsIn(PLAN_TYPES)
  @IsOptional()
  plan_type?: string;

  @IsString()
  @IsIn(PLAN_STATUSES)
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  applies_to?: string;

  @IsDateString()
  start_date!: string;

  @IsDateString()
  @IsOptional()
  end_date?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  pool_amount?: number;

  @IsString()
  @IsOptional()
  pool_currency?: string;

  @IsString()
  @IsOptional()
  distribution_rule?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateCompensationPlanDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsIn(PLAN_TYPES)
  @IsOptional()
  plan_type?: string;

  @IsString()
  @IsIn(PLAN_STATUSES)
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  applies_to?: string;

  @IsDateString()
  @IsOptional()
  start_date?: string;

  @IsDateString()
  @IsOptional()
  end_date?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  pool_amount?: number;

  @IsString()
  @IsOptional()
  pool_currency?: string;

  @IsString()
  @IsOptional()
  distribution_rule?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

/* ---------- Benefit ---------- */

export class CreateBenefitDto {
  @IsString()
  @IsNotEmpty()
  benefit_code!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsIn(BENEFIT_TYPES)
  @IsOptional()
  benefit_type?: string;

  @IsString()
  @IsIn(CONTRIBUTION_MODELS)
  @IsOptional()
  contribution_model?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  employer_share_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  employee_share_pct?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  annual_cost?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsString()
  @IsOptional()
  eligibility_rule?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateBenefitDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsIn(BENEFIT_TYPES)
  @IsOptional()
  benefit_type?: string;

  @IsString()
  @IsIn(CONTRIBUTION_MODELS)
  @IsOptional()
  contribution_model?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  employer_share_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  employee_share_pct?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  annual_cost?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsString()
  @IsOptional()
  eligibility_rule?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

/* ---------- Benefit Enrollment ---------- */

export class CreateBenefitEnrollmentDto {
  @IsString()
  @IsNotEmpty()
  employee_id!: string;

  @IsString()
  @IsNotEmpty()
  employee_name!: string;

  @IsString()
  @IsNotEmpty()
  benefit_id!: string;

  @IsString()
  @IsIn(ENROLLMENT_STATUSES)
  @IsOptional()
  status?: string;

  @IsDateString()
  enrolled_at!: string;

  @IsDateString()
  effective_from!: string;

  @IsDateString()
  @IsOptional()
  effective_to?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  employer_contribution?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  employee_contribution?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateBenefitEnrollmentDto {
  @IsString()
  @IsIn(ENROLLMENT_STATUSES)
  @IsOptional()
  status?: string;

  @IsDateString()
  @IsOptional()
  effective_from?: string;

  @IsDateString()
  @IsOptional()
  effective_to?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  employer_contribution?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  employee_contribution?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

/* ---------- Open Enrollment ---------- */

export class CreateOpenEnrollmentDto {
  @IsString()
  @IsNotEmpty()
  window_code!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  plan_year!: string;

  @IsString()
  @IsIn(WINDOW_STATUSES)
  @IsOptional()
  status?: string;

  @IsDateString()
  starts_at!: string;

  @IsDateString()
  ends_at!: string;

  @IsBoolean()
  @IsOptional()
  auto_enroll_defaults?: boolean;

  @IsString()
  @IsOptional()
  instructions?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateOpenEnrollmentDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsIn(WINDOW_STATUSES)
  @IsOptional()
  status?: string;

  @IsDateString()
  @IsOptional()
  starts_at?: string;

  @IsDateString()
  @IsOptional()
  ends_at?: string;

  @IsBoolean()
  @IsOptional()
  auto_enroll_defaults?: boolean;

  @IsString()
  @IsOptional()
  instructions?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

/* ---------- Bonus Award ---------- */

export class CreateBonusAwardDto {
  @IsString()
  @IsNotEmpty()
  employee_id!: string;

  @IsString()
  @IsNotEmpty()
  employee_name!: string;

  @IsString()
  @IsNotEmpty()
  plan_id!: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsNotEmpty()
  reason!: string;

  @IsString()
  @IsIn(AWARD_STATUSES)
  @IsOptional()
  status?: string;

  @IsDateString()
  award_date!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateBonusAwardDto {
  @IsString()
  @IsIn(AWARD_STATUSES)
  @IsOptional()
  status?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  amount?: number;

  @IsString()
  @IsOptional()
  reason?: string;

  @IsDateString()
  @IsOptional()
  award_date?: string;

  @IsDateString()
  @IsOptional()
  paid_date?: string;

  @IsString()
  @IsOptional()
  approved_by?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export {
  PLAN_STATUSES,
  PLAN_TYPES,
  BENEFIT_TYPES,
  CONTRIBUTION_MODELS,
  ENROLLMENT_STATUSES,
  WINDOW_STATUSES,
  AWARD_STATUSES,
};
