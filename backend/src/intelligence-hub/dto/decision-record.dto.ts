import { IsString, IsOptional, IsEnum, IsNumber, Min, Max, IsArray, IsObject, ValidateNested, IsDateString, IsUUID, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { DecisionType, DecisionStatus, DecisionImpact } from '../entities/decision-record.entity';

export class DecisionOptionDto {
  @IsString()
  option: string;

  @IsArray()
  @IsString({ each: true })
  pros: string[];

  @IsArray()
  @IsString({ each: true })
  cons: string[];

  @IsNumber()
  @Min(0)
  @Max(100)
  score: number;

  @IsBoolean()
  selected: boolean;
}

export class DecisionReviewerDto {
  @IsString()
  @IsUUID()
  user_id: string;

  @IsString()
  role: string;

  @IsOptional()
  @IsString()
  decision?: string;

  @IsOptional()
  @IsString()
  comments?: string;
}

export class CreateDecisionRecordDto {
  @IsEnum(DecisionType)
  decision_type: DecisionType;

  @IsOptional()
  @IsEnum(DecisionImpact)
  impact_level?: DecisionImpact;

  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsOptional()
  @IsString()
  rationale?: string;

  @IsOptional()
  @IsObject()
  context?: Record<string, any>;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DecisionOptionDto)
  options_considered: DecisionOptionDto[];

  @IsOptional()
  @IsString()
  selected_option?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supporting_insights?: string[];

  @IsOptional()
  @IsString()
  @IsUUID()
  related_insight_id?: string;

  @IsOptional()
  @IsString()
  @IsUUID()
  decision_maker?: string;

  @IsOptional()
  @IsString()
  decision_maker_role?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DecisionReviewerDto)
  reviewers?: DecisionReviewerDto[];

  @IsOptional()
  @IsNumber()
  @Min(1)
  approval_threshold?: number;

  @IsOptional()
  @IsObject()
  execution_plan?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  kpis_to_track?: string[];

  @IsOptional()
  @IsObject()
  expected_outcome?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  confidence_score?: number;

  @IsOptional()
  @IsObject()
  risk_assessment?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsDateString()
  due_date?: string;
}

export class UpdateDecisionRecordDto {
  @IsOptional()
  @IsEnum(DecisionStatus)
  status?: DecisionStatus;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  rationale?: string;

  @IsOptional()
  @IsObject()
  context?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DecisionOptionDto)
  options_considered?: DecisionOptionDto[];

  @IsOptional()
  @IsString()
  selected_option?: string;

  @IsOptional()
  @IsObject()
  execution_plan?: Record<string, any>;

  @IsOptional()
  @IsObject()
  execution_result?: Record<string, any>;

  @IsOptional()
  @IsObject()
  actual_outcome?: Record<string, any>;

  @IsOptional()
  @IsDateString()
  outcome_measured_at?: string;

  @IsOptional()
  @IsString()
  rollback_reason?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ApproveDecisionDto {
  @IsString()
  @IsUUID()
  user_id: string;

  @IsString()
  role: string;

  @IsOptional()
  @IsString()
  comments?: string;
}

export class RejectDecisionDto {
  @IsString()
  @IsUUID()
  user_id: string;

  @IsString()
  role: string;

  @IsString()
  comments: string;
}

export class ExecuteDecisionDto {
  @IsString()
  @IsUUID()
  executed_by: string;

  @IsOptional()
  @IsObject()
  execution_result?: Record<string, any>;
}

export class RollbackDecisionDto {
  @IsString()
  @IsUUID()
  rolled_back_by: string;

  @IsString()
  rollback_reason: string;
}

export class DecisionRecordFiltersDto {
  @IsOptional()
  @IsEnum(DecisionType)
  decision_type?: DecisionType;

  @IsOptional()
  @IsEnum(DecisionStatus)
  status?: DecisionStatus;

  @IsOptional()
  @IsEnum(DecisionImpact)
  impact_level?: DecisionImpact;

  @IsOptional()
  @IsDateString()
  created_after?: string;

  @IsOptional()
  @IsDateString()
  created_before?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}