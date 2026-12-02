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

const PLAN_STATUSES = ['active', 'archived'];
const TASK_CATEGORIES = ['documentation', 'provisioning', 'training', 'introduction', 'compliance', 'equipment'];
const TASK_STATUSES = ['pending', 'in_progress', 'completed', 'skipped', 'blocked'];
const INSTANCE_STATUSES = ['started', 'in_progress', 'completed', 'paused', 'cancelled'];
const OFFBOARDING_STATUSES = ['initiated', 'in_progress', 'cleared', 'completed', 'cancelled'];
const OFFBOARDING_REASONS = ['resignation', 'termination', 'retirement', 'layoff', 'end_of_contract'];
const OFF_TASK_STATUSES = ['pending', 'completed', 'waived'];

/* ---------- Onboarding Plan ---------- */

export class CreateOnboardingPlanDto {
  @IsString()
  @IsNotEmpty()
  plan_code!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsOptional()
  role?: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsInt()
  @Min(1)
  @Max(365)
  @IsOptional()
  default_duration_days?: number;

  @IsString()
  @IsIn(PLAN_STATUSES)
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateOnboardingPlanDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  role?: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsInt()
  @Min(1)
  @Max(365)
  @IsOptional()
  default_duration_days?: number;

  @IsString()
  @IsIn(PLAN_STATUSES)
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

/* ---------- Onboarding Task ---------- */

export class CreateOnboardingTaskDto {
  @IsString()
  @IsNotEmpty()
  plan_id!: string;

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsIn(TASK_CATEGORIES)
  @IsOptional()
  category?: string;

  @IsString()
  @IsIn(TASK_STATUSES)
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  assignee_id?: string;

  @IsString()
  @IsOptional()
  assignee_name?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  order_index?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateOnboardingTaskDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsIn(TASK_CATEGORIES)
  @IsOptional()
  category?: string;

  @IsString()
  @IsIn(TASK_STATUSES)
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  assignee_id?: string;

  @IsString()
  @IsOptional()
  assignee_name?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  order_index?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

/* ---------- Onboarding Instance ---------- */

export class CreateOnboardingInstanceDto {
  @IsString()
  @IsNotEmpty()
  employee_id!: string;

  @IsString()
  @IsNotEmpty()
  employee_name!: string;

  @IsString()
  @IsNotEmpty()
  plan_id!: string;

  @IsString()
  @IsIn(INSTANCE_STATUSES)
  @IsOptional()
  status?: string;

  @IsDateString()
  start_date!: string;

  @IsDateString()
  @IsOptional()
  target_completion_date?: string;

  @IsString()
  @IsOptional()
  buddy_id?: string;

  @IsString()
  @IsOptional()
  buddy_name?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateOnboardingInstanceDto {
  @IsString()
  @IsIn(INSTANCE_STATUSES)
  @IsOptional()
  status?: string;

  @IsDateString()
  @IsOptional()
  target_completion_date?: string;

  @IsString()
  @IsOptional()
  buddy_id?: string;

  @IsString()
  @IsOptional()
  buddy_name?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

/* ---------- Offboarding Process ---------- */

export class CreateOffboardingProcessDto {
  @IsString()
  @IsNotEmpty()
  employee_id!: string;

  @IsString()
  @IsNotEmpty()
  employee_name!: string;

  @IsString()
  @IsIn(OFFBOARDING_REASONS)
  reason!: string;

  @IsString()
  @IsIn(OFFBOARDING_STATUSES)
  @IsOptional()
  status?: string;

  @IsDateString()
  last_working_date!: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  notice_period_days?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateOffboardingProcessDto {
  @IsString()
  @IsIn(OFFBOARDING_STATUSES)
  @IsOptional()
  status?: string;

  @IsDateString()
  @IsOptional()
  last_working_date?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  notice_period_days?: number;

  @IsDateString()
  @IsOptional()
  relieving_date?: string;

  @IsBoolean()
  @IsOptional()
  exit_interview_done?: boolean;

  @IsDateString()
  @IsOptional()
  exit_interview_date?: string;

  @IsString()
  @IsOptional()
  exit_interviewer_id?: string;

  @IsBoolean()
  @IsOptional()
  assets_returned?: boolean;

  @IsBoolean()
  @IsOptional()
  clearance_certificate?: boolean;

  @IsString()
  @IsOptional()
  feedback_summary?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

/* ---------- Offboarding Task ---------- */

export class CreateOffboardingTaskDto {
  @IsString()
  @IsNotEmpty()
  process_id!: string;

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsString()
  @IsIn(OFF_TASK_STATUSES)
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  assignee_id?: string;

  @IsString()
  @IsOptional()
  assignee_name?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  order_index?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateOffboardingTaskDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsString()
  @IsIn(OFF_TASK_STATUSES)
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  assignee_id?: string;

  @IsString()
  @IsOptional()
  assignee_name?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  order_index?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export {
  PLAN_STATUSES,
  TASK_CATEGORIES,
  TASK_STATUSES,
  INSTANCE_STATUSES,
  OFFBOARDING_STATUSES,
  OFFBOARDING_REASONS,
  OFF_TASK_STATUSES,
};
