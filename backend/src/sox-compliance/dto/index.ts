import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

const CONTROL_TYPES = ['preventive', 'detective', 'corrective'];
const CATEGORIES = ['itgc', 'financial', 'operational'];
const FREQUENCIES = ['continuous', 'daily', 'weekly', 'monthly', 'quarterly', 'annual'];
const RISK = ['high', 'medium', 'low'];
const CONCLUSIONS = ['effective', 'partially_effective', 'ineffective', 'not_tested'];
const SEVERITIES = ['deficiency', 'significant_deficiency', 'material_weakness'];
const DEFICIENCY_STATUS = ['open', 'in_remediation', 'remediated', 'accepted'];

export class CreateControlDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsIn(CONTROL_TYPES)
  @IsOptional()
  control_type?: string;

  @IsIn(CATEGORIES)
  @IsOptional()
  category?: string;

  @IsIn(FREQUENCIES)
  @IsOptional()
  frequency?: string;

  @IsIn(RISK)
  @IsOptional()
  risk_rating?: string;

  @IsString()
  @IsOptional()
  description?: string;
}

export class UpdateControlDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsIn(RISK)
  @IsOptional()
  risk_rating?: string;

  @IsString()
  @IsOptional()
  description?: string;
}

export class RecordTestDto {
  @IsDateString()
  period!: string;

  @IsInt()
  @Min(0)
  sample_size!: number;

  @IsInt()
  @Min(0)
  deviation_count!: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  population?: number;

  @IsIn(['high', 'moderate'])
  @IsOptional()
  confidence?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateDeficiencyDto {
  @IsIn(SEVERITIES)
  severity!: string;

  @IsString()
  description!: string;

  @IsString()
  @IsOptional()
  remediation_plan?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;
}

export class UpdateDeficiencyDto {
  @IsIn(DEFICIENCY_STATUS)
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  remediation_plan?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;
}

export class CreateSodRuleDto {
  @IsString()
  code!: string;

  @IsString()
  description!: string;

  @IsString()
  activity_a!: string;

  @IsString()
  activity_b!: string;

  @IsIn(RISK)
  @IsOptional()
  risk_level?: string;
}

export class ScanSodDto {
  @IsString()
  role!: string;

  @IsString()
  user_id!: string;

  activities!: string[];
}

export class ResolveConflictDto {
  @IsIn(['mitigated', 'accepted'])
  status!: string;

  @IsString()
  @IsOptional()
  mitigation?: string;
}