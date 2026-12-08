import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min, IsEnum,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  RISK_CATEGORIES,
  RISK_STATUSES,
  RISK_SEVERITIES,
  RISK_LIKELIHOODS,
  type RiskCategory,
  type RiskStatus,
  type RiskSeverity,
  type RiskLikelihood,
} from '../entities/risk.entity';
import { INCIDENT_SEVERITIES, type IncidentSeverity } from '../entities/risk-incident.entity';
import { MITIGATION_STATUSES, type MitigationStatus } from '../entities/risk-mitigation.entity';

export class CreateRiskMitigationDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  owner?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsIn(MITIGATION_STATUSES)
  @IsOptional()
  status?: MitigationStatus;

  @IsInt()
  @Min(0)
  @Max(100)
  @IsOptional()
  progress_percent?: number;
}

export class CreateRiskIncidentDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsIn(INCIDENT_SEVERITIES)
  @IsOptional()
  severity?: IncidentSeverity;

  @IsDateString()
  @IsOptional()
  incident_date?: string;

  @IsString()
  @IsOptional()
  reported_by?: string;

  @IsString()
  @IsOptional()
  impact?: string;
}

export class CreateRiskDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsIn(RISK_CATEGORIES, { message: 'Invalid risk category' })
  @IsOptional()
  category?: RiskCategory;

  @IsIn(RISK_STATUSES, { message: 'Invalid risk status' })
  @IsOptional()
  status?: RiskStatus;

  @IsIn(RISK_SEVERITIES, { message: 'Invalid severity' })
  @IsOptional()
  severity?: RiskSeverity;

  @IsIn(RISK_LIKELIHOODS, { message: 'Invalid likelihood' })
  @IsOptional()
  likelihood?: RiskLikelihood;

  @IsInt()
  @Min(0)
  @Max(25)
  @IsOptional()
  risk_score?: number;

  @IsString()
  @IsOptional()
  owner?: string;

  @IsString()
  @IsOptional()
  risk_owner_email?: string;

  @IsDateString()
  @IsOptional()
  identified_date?: string;

  @IsDateString()
  @IsOptional()
  assessment_date?: string;

  @IsDateString()
  @IsOptional()
  target_resolution_date?: string;

  @IsString()
  @IsOptional()
  impact_description?: string;

  @IsString()
  @IsOptional()
  mitigation_plan?: string;

  @IsString()
  @IsOptional()
  contingency_plan?: string;

  @IsString()
  @IsOptional()
  early_warning_indicators?: string;

  @IsBoolean()
  @IsOptional()
  is_mitigated?: boolean;

  @IsInt()
  @Min(0)
  @Max(25)
  @IsOptional()
  residual_score?: number;

  @IsString()
  @IsOptional()
  internal_notes?: string;

  @IsArray()
  @IsOptional()
  @Type(() => CreateRiskMitigationDto)
  mitigations?: CreateRiskMitigationDto[];

  @IsArray()
  @IsOptional()
  @Type(() => CreateRiskIncidentDto)
  incidents?: CreateRiskIncidentDto[];
}

export class UpdateRiskDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsIn(RISK_CATEGORIES)
  @IsOptional()
  category?: RiskCategory;

  @IsIn(RISK_STATUSES)
  @IsOptional()
  status?: RiskStatus;

  @IsIn(RISK_SEVERITIES)
  @IsOptional()
  severity?: RiskSeverity;

  @IsIn(RISK_LIKELIHOODS)
  @IsOptional()
  likelihood?: RiskLikelihood;

  @IsInt()
  @Min(0)
  @Max(25)
  @IsOptional()
  risk_score?: number;

  @IsString()
  @IsOptional()
  owner?: string;

  @IsString()
  @IsOptional()
  risk_owner_email?: string;

  @IsDateString()
  @IsOptional()
  target_resolution_date?: string;

  @IsString()
  @IsOptional()
  impact_description?: string;

  @IsString()
  @IsOptional()
  mitigation_plan?: string;

  @IsString()
  @IsOptional()
  contingency_plan?: string;

  @IsString()
  @IsOptional()
  internal_notes?: string;
}

export class RiskQueryDto {
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number;

  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit?: number;

  @IsString()
  @IsOptional()
  sort_by?: string;

  @IsString()
  @IsOptional()
  sort_order?: 'ASC' | 'DESC';

  @IsString()
  @IsOptional()
  q?: string;

  @IsIn(RISK_STATUSES, { each: true })
  @IsArray()
  @IsOptional()
  status?: RiskStatus[];

  @IsIn(RISK_CATEGORIES, { each: true })
  @IsArray()
  @IsOptional()
  category?: RiskCategory[];

  @IsIn(RISK_SEVERITIES, { each: true })
  @IsArray()
  @IsOptional()
  severity?: RiskSeverity[];
}
