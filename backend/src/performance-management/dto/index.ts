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

const CYCLE_STATUSES = ['draft', 'active', 'closed', 'archived'];
const CYCLE_FREQUENCIES = ['quarterly', 'half_yearly', 'annual'];
const GOAL_STATUSES = ['draft', 'active', 'achieved', 'not_achieved', 'paused', 'cancelled'];
const GOAL_TYPES = ['individual', 'team', 'department', 'company'];
const REVIEW_TYPES = ['self', 'manager', 'peer', 'subordinate'];
const REVIEW_STATUSES = ['draft', 'submitted', 'finalized'];
const COMPETENCY_LEVELS = ['foundation', 'intermediate', 'advanced', 'expert'];

/* ---------- Review Cycle ---------- */

export class CreateReviewCycleDto {
  @IsString()
  @IsNotEmpty()
  cycle_code!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsIn(CYCLE_FREQUENCIES)
  @IsOptional()
  frequency?: string;

  @IsDateString()
  start_date!: string;

  @IsDateString()
  end_date!: string;

  @IsDateString()
  @IsOptional()
  self_review_deadline?: string;

  @IsDateString()
  @IsOptional()
  manager_review_deadline?: string;

  @IsString()
  @IsIn(CYCLE_STATUSES)
  @IsOptional()
  status?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  goal_weight_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  competency_weight_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  values_weight_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  min_rating?: number;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  max_rating?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateReviewCycleDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsIn(CYCLE_FREQUENCIES)
  @IsOptional()
  frequency?: string;

  @IsDateString()
  @IsOptional()
  start_date?: string;

  @IsDateString()
  @IsOptional()
  end_date?: string;

  @IsDateString()
  @IsOptional()
  self_review_deadline?: string;

  @IsDateString()
  @IsOptional()
  manager_review_deadline?: string;

  @IsString()
  @IsIn(CYCLE_STATUSES)
  @IsOptional()
  status?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  goal_weight_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  competency_weight_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  values_weight_pct?: number;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  min_rating?: number;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  max_rating?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

/* ---------- Goal ---------- */

export class CreateGoalDto {
  @IsString()
  @IsNotEmpty()
  employee_id!: string;

  @IsString()
  @IsNotEmpty()
  employee_name!: string;

  @IsString()
  @IsNotEmpty()
  cycle_id!: string;

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsIn(GOAL_TYPES)
  @IsOptional()
  goal_type?: string;

  @IsString()
  @IsOptional()
  parent_goal_id?: string;

  @IsString()
  @IsIn(GOAL_STATUSES)
  @IsOptional()
  status?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  target_value?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  current_value?: number;

  @IsString()
  @IsOptional()
  unit?: string;

  @IsDateString()
  start_date!: string;

  @IsDateString()
  end_date!: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  weight_pct?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateGoalDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsIn(GOAL_TYPES)
  @IsOptional()
  goal_type?: string;

  @IsString()
  @IsOptional()
  parent_goal_id?: string;

  @IsString()
  @IsIn(GOAL_STATUSES)
  @IsOptional()
  status?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  target_value?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  current_value?: number;

  @IsString()
  @IsOptional()
  unit?: string;

  @IsDateString()
  @IsOptional()
  start_date?: string;

  @IsDateString()
  @IsOptional()
  end_date?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  weight_pct?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

/* ---------- Review ---------- */

export class CreateReviewDto {
  @IsString()
  @IsNotEmpty()
  cycle_id!: string;

  @IsString()
  @IsNotEmpty()
  employee_id!: string;

  @IsString()
  @IsNotEmpty()
  employee_name!: string;

  @IsString()
  @IsNotEmpty()
  reviewer_id!: string;

  @IsString()
  @IsNotEmpty()
  reviewer_name!: string;

  @IsString()
  @IsIn(REVIEW_TYPES)
  @IsOptional()
  review_type?: string;

  @IsString()
  @IsIn(REVIEW_STATUSES)
  @IsOptional()
  status?: string;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  goal_score?: number;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  competency_score?: number;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  values_score?: number;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  overall_score?: number;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  overall_rating?: number;

  @IsString()
  @IsOptional()
  strengths?: string;

  @IsString()
  @IsOptional()
  improvements?: string;

  @IsString()
  @IsOptional()
  development_plan?: string;

  @IsString()
  @IsOptional()
  comments?: string;
}

export class UpdateReviewDto {
  @IsString()
  @IsOptional()
  status?: string;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  goal_score?: number;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  competency_score?: number;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  values_score?: number;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  overall_score?: number;

  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  overall_rating?: number;

  @IsString()
  @IsOptional()
  strengths?: string;

  @IsString()
  @IsOptional()
  improvements?: string;

  @IsString()
  @IsOptional()
  development_plan?: string;

  @IsString()
  @IsOptional()
  comments?: string;
}

/* ---------- Competency ---------- */

export class CreateCompetencyDto {
  @IsString()
  @IsNotEmpty()
  competency_code!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  category!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsIn(COMPETENCY_LEVELS)
  @IsOptional()
  default_level?: string;

  @IsBoolean()
  @IsOptional()
  is_core?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateCompetencyDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsIn(COMPETENCY_LEVELS)
  @IsOptional()
  default_level?: string;

  @IsBoolean()
  @IsOptional()
  is_core?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

/* ---------- Competency Rating ---------- */

export class CreateCompetencyRatingDto {
  @IsString()
  @IsNotEmpty()
  employee_id!: string;

  @IsString()
  @IsNotEmpty()
  cycle_id!: string;

  @IsString()
  @IsNotEmpty()
  competency_id!: string;

  @IsString()
  @IsOptional()
  review_id?: string;

  @IsNumber()
  @Min(0)
  @Max(5)
  rating!: number;

  @IsString()
  @IsOptional()
  comments?: string;

  @IsString()
  @IsOptional()
  evidence?: string;

  @IsString()
  @IsOptional()
  assessed_by?: string;
}

export class UpdateCompetencyRatingDto {
  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  rating?: number;

  @IsString()
  @IsOptional()
  comments?: string;

  @IsString()
  @IsOptional()
  evidence?: string;

  @IsString()
  @IsOptional()
  assessed_by?: string;
}

export {
  CYCLE_STATUSES,
  CYCLE_FREQUENCIES,
  GOAL_STATUSES,
  GOAL_TYPES,
  REVIEW_TYPES,
  REVIEW_STATUSES,
  COMPETENCY_LEVELS,
};
