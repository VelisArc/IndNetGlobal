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

const DELIVERY = ['online', 'classroom', 'on_the_job', 'external'];
const METHODS = ['full', 'proportionate', 'equity'];
const ASSIGNEE_TYPES = ['employee', 'supplier_contact', 'user'];
const SCORE_COMPONENTS = ['score', 'weight'];

export class CreateCourseDto {
  @IsString()
  code!: string;

  @IsString()
  title!: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsIn(DELIVERY)
  @IsOptional()
  delivery_mode?: string;

  @IsInt()
  @Min(1)
  @Max(10080)
  @IsOptional()
  duration_minutes?: number;

  @IsInt()
  @Min(0)
  @Max(120)
  @IsOptional()
  validity_months?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  passing_score?: number;

  @IsBoolean()
  @IsOptional()
  mandatory?: boolean;

  @IsString()
  @IsOptional()
  department?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateCourseDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsIn(DELIVERY)
  @IsOptional()
  delivery_mode?: string;

  @IsInt()
  @Min(1)
  @Max(10080)
  @IsOptional()
  duration_minutes?: number;

  @IsInt()
  @Min(0)
  @Max(120)
  @IsOptional()
  validity_months?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  passing_score?: number;

  @IsBoolean()
  @IsOptional()
  mandatory?: boolean;

  @IsString()
  @IsOptional()
  department?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CourseStatusDto {
  @IsIn(['draft', 'active', 'retired'])
  status!: string;
}

export class CreateRequirementDto {
  @IsUUID()
  course_id!: string;

  @IsString()
  role!: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsBoolean()
  @IsOptional()
  mandatory?: boolean;

  @IsInt()
  @Min(1)
  @Max(120)
  @IsOptional()
  recurrence_months?: number;

  @IsDateString()
  @IsOptional()
  effective_from?: string;
}

export class RequirementStatusDto {
  @IsIn(['active', 'inactive'])
  status!: string;
}

export class CreateAssignmentDto {
  @IsUUID()
  course_id!: string;

  @IsIn(ASSIGNEE_TYPES)
  @IsOptional()
  assignee_type?: string;

  @IsString()
  assignee_ref!: string;

  @IsString()
  @IsOptional()
  assignee_name?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsIn(['low', 'normal', 'high', 'critical'])
  @IsOptional()
  priority?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class RosterPersonDto {
  @IsString()
  ref!: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  role?: string;

  @IsString()
  @IsOptional()
  department?: string;
}

export class GenerateAssignmentsDto {
  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RosterPersonDto)
  people!: RosterPersonDto[];
}

/** Scope and target date for generation from the tenant's workforce master. */
export class GenerateWorkforceAssignmentsDto {
  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsString()
  @IsOptional()
  department?: string;
}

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

export class StartAssignmentDto {
  @IsString()
  @IsOptional()
  notes?: string;
}

export class CompleteAssignmentDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScoreComponentDto)
  @IsOptional()
  components?: ScoreComponentDto[];

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  score?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class AssignmentStatusDto {
  @IsIn(['waived', 'failed'])
  status!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class RevokeCertificateDto {
  @IsString()
  reason!: string;
}

export class UpsertSkillDto {
  @IsString()
  holder_ref!: string;

  @IsString()
  @IsOptional()
  holder_name?: string;

  @IsString()
  skill_code!: string;

  @IsString()
  skill_name!: string;

  @IsInt()
  @Min(0)
  @Max(5)
  required_level!: number;

  @IsInt()
  @Min(0)
  @Max(5)
  current_level!: number;

  @IsDateString()
  @IsOptional()
  assessed_at?: string;

  @IsString()
  @IsOptional()
  assessor?: string;

  @IsString()
  @IsOptional()
  evidence?: string;
}

export class ComplianceMatrixDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RosterPersonDto)
  people!: RosterPersonDto[];

  @IsDateString()
  @IsOptional()
  as_of?: string;
}

export class ComplianceQueryDto {
  @IsDateString()
  @IsOptional()
  as_of?: string;
}
