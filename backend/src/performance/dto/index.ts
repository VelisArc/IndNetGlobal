import {
  IsArray,
  IsBoolean,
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

export const OBJECTIVE_STATUSES = ['draft', 'active', 'completed', 'archived', 'cancelled'] as const;
export const OBJECTIVE_TYPES = ['company', 'team', 'individual'] as const;
export const KEY_RESULT_STATUSES = ['not_started', 'in_progress', 'achieved', 'at_risk', 'missed'] as const;
export const REVIEW_CYCLE_STATUSES = ['draft', 'open', 'closed', 'archived'] as const;
export const REVIEW_STATUSES = ['self_assessment', 'manager_review', 'hr_review', 'finalized'] as const;
export const FEEDBACK_TYPES = ['peer', 'manager', 'self', 'upward'] as const;
export const FEEDBACK_VISIBILITIES = ['anonymous', 'attributed'] as const;

export class CreateObjectiveDto {
  @IsString()
  @MaxLength(300)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsIn(OBJECTIVE_TYPES)
  objectiveType!: (typeof OBJECTIVE_TYPES)[number];

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @IsUUID()
  cycleId?: string;

  @IsOptional()
  @IsDecimal()
  targetValue?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  weight?: number;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];
}

export class UpdateObjectiveDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsIn(OBJECTIVE_STATUSES)
  status?: (typeof OBJECTIVE_STATUSES)[number];

  @IsOptional()
  @IsDecimal()
  currentValue?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class CreateKeyResultDto {
  @IsUUID()
  objectiveId!: string;

  @IsString()
  @MaxLength(300)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsDecimal()
  @IsPositive()
  targetValue!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  weight?: number;

  @IsOptional()
  @IsBoolean()
  isBinary?: boolean;

  @IsOptional()
  @IsIn(KEY_RESULT_STATUSES)
  status?: (typeof KEY_RESULT_STATUSES)[number];

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class UpdateKeyResultDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsDecimal()
  currentValue?: string;

  @IsOptional()
  @IsIn(KEY_RESULT_STATUSES)
  status?: (typeof KEY_RESULT_STATUSES)[number];

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class CreateReviewCycleDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsOptional()
  @IsDateString()
  selfAssessmentDue?: string;

  @IsOptional()
  @IsDateString()
  managerReviewDue?: string;

  @IsOptional()
  @IsDateString()
  hrReviewDue?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateReviewCycleDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsIn(REVIEW_CYCLE_STATUSES)
  status?: (typeof REVIEW_CYCLE_STATUSES)[number];

  @IsOptional()
  @IsDateString()
  selfAssessmentDue?: string;

  @IsOptional()
  @IsDateString()
  managerReviewDue?: string;

  @IsOptional()
  @IsDateString()
  hrReviewDue?: string;
}

export class CreateReviewDto {
  @IsUUID()
  reviewCycleId!: string;

  @IsUUID()
  revieweeId!: string;

  @IsString()
  @MaxLength(200)
  revieweeName!: string;

  @IsOptional()
  @IsUUID()
  reviewerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reviewerName?: string;
}

export class UpdateReviewDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  selfRating?: number;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  selfComments?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  managerRating?: number;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  managerComments?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  finalRating?: number;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  hrComments?: string;

  @IsOptional()
  @IsIn(REVIEW_STATUSES)
  status?: (typeof REVIEW_STATUSES)[number];
}

export class CreateFeedbackDto {
  @IsUUID()
  reviewId!: string;

  @IsUUID()
  fromId!: string;

  @IsString()
  @MaxLength(200)
  fromName!: string;

  @IsIn(FEEDBACK_TYPES)
  feedbackType!: (typeof FEEDBACK_TYPES)[number];

  @IsOptional()
  @IsIn(FEEDBACK_VISIBILITIES)
  visibility?: (typeof FEEDBACK_VISIBILITIES)[number];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @IsString()
  comments!: string;
}

export class ListObjectivesQuery {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsUUID()
  cycleId?: string;

  @IsOptional()
  @IsString()
  search?: string;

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

export class ListReviewsQuery {
  @IsOptional()
  @IsUUID()
  reviewCycleId?: string;

  @IsOptional()
  @IsUUID()
  revieweeId?: string;

  @IsOptional()
  @IsString()
  status?: string;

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

export class PerformanceStatsQuery {
  @IsOptional()
  @IsUUID()
  reviewCycleId?: string;
}
