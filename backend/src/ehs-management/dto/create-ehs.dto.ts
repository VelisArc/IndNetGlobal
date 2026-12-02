import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import type { EhsIncidentType, EhsIncidentSeverity, EhsIncidentStatus } from '../entities/ehs-incident.entity';
import { EHS_INCIDENT_TYPES, EHS_INCIDENT_SEVERITIES, EHS_INCIDENT_STATUSES } from '../entities/ehs-incident.entity';
import type { EhsInspectionType, EhsInspectionStatus } from '../entities/ehs-inspection.entity';
import { EHS_INSPECTION_TYPES, EHS_INSPECTION_STATUSES } from '../entities/ehs-inspection.entity';
import type { EhsFindingSeverity, EhsFindingStatus } from '../entities/ehs-finding.entity';
import { EHS_FINDING_SEVERITIES, EHS_FINDING_STATUSES } from '../entities/ehs-finding.entity';
import type { EhsTrainingType, EhsTrainingStatus } from '../entities/ehs-training.entity';
import { EHS_TRAINING_TYPES, EHS_TRAINING_STATUSES } from '../entities/ehs-training.entity';

export class CreateEhsFindingDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(EHS_FINDING_SEVERITIES)
  @IsOptional()
  severity?: EhsFindingSeverity;

  @IsString()
  @IsOptional()
  regulation_reference?: string;

  @IsString()
  @IsOptional()
  corrective_action?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsString()
  @IsOptional()
  assigned_to?: string;

  @IsString()
  @IsOptional()
  evidence_url?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateEhsIncidentDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(EHS_INCIDENT_TYPES)
  @IsOptional()
  incident_type?: EhsIncidentType;

  @IsEnum(EHS_INCIDENT_SEVERITIES)
  @IsOptional()
  severity?: EhsIncidentSeverity;

  @IsDateString()
  @IsOptional()
  incident_date?: string;

  @IsString()
  @IsOptional()
  reported_by?: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsString()
  @IsOptional()
  injured_party?: string;

  @IsString()
  @IsOptional()
  nature_of_injury?: string;

  @IsString()
  @IsOptional()
  root_cause?: string;

  @IsString()
  @IsOptional()
  corrective_action?: string;

  @IsString()
  @IsOptional()
  preventive_action?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  lost_work_days?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  restricted_work_days?: number;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsArray()
  @IsOptional()
  @Type(() => CreateEhsFindingDto)
  findings?: CreateEhsFindingDto[];
}

export class CreateEhsInspectionDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(EHS_INSPECTION_TYPES)
  @IsOptional()
  inspection_type?: EhsInspectionType;

  @IsDateString()
  @IsOptional()
  inspection_date?: string;

  @IsString()
  @IsOptional()
  inspector?: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsString()
  @IsOptional()
  summary?: string;

  @IsString()
  @IsOptional()
  recommendations?: string;

  @IsArray()
  @IsOptional()
  @Type(() => CreateEhsFindingDto)
  findings?: CreateEhsFindingDto[];
}

export class CreateEhsTrainingDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(EHS_TRAINING_TYPES)
  @IsOptional()
  training_type?: EhsTrainingType;

  @IsDateString()
  @IsOptional()
  training_date?: string;

  @IsDateString()
  @IsOptional()
  expiry_date?: string;

  @IsString()
  @IsOptional()
  trainer?: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  attendee_count?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  passed_count?: number;

  @IsString()
  @IsOptional()
  curriculum?: string;

  @IsString()
  @IsOptional()
  certification_body?: string;

  @IsBoolean()
  @IsOptional()
  is_mandatory?: boolean;

  @IsInt()
  @Min(0)
  @Max(3650)
  @IsOptional()
  validity_period_days?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateEhsIncidentDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(EHS_INCIDENT_TYPES)
  @IsOptional()
  incident_type?: EhsIncidentType;

  @IsEnum(EHS_INCIDENT_SEVERITIES)
  @IsOptional()
  severity?: EhsIncidentSeverity;

  @IsEnum(EHS_INCIDENT_STATUSES)
  @IsOptional()
  status?: EhsIncidentStatus;

  @IsString()
  @IsOptional()
  root_cause?: string;

  @IsString()
  @IsOptional()
  corrective_action?: string;

  @IsString()
  @IsOptional()
  preventive_action?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateEhsInspectionDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(EHS_INSPECTION_TYPES)
  @IsOptional()
  inspection_type?: EhsInspectionType;

  @IsEnum(EHS_INSPECTION_STATUSES)
  @IsOptional()
  status?: EhsInspectionStatus;

  @IsString()
  @IsOptional()
  summary?: string;

  @IsString()
  @IsOptional()
  recommendations?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateEhsTrainingDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(EHS_TRAINING_TYPES)
  @IsOptional()
  training_type?: EhsTrainingType;

  @IsEnum(EHS_TRAINING_STATUSES)
  @IsOptional()
  status?: EhsTrainingStatus;

  @IsDateString()
  @IsOptional()
  expiry_date?: string;

  @IsString()
  @IsOptional()
  trainer?: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  attendee_count?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  passed_count?: number;

  @IsString()
  @IsOptional()
  curriculum?: string;

  @IsString()
  @IsOptional()
  certification_body?: string;

  @IsBoolean()
  @IsOptional()
  is_mandatory?: boolean;

  @IsInt()
  @Min(0)
  @Max(3650)
  @IsOptional()
  validity_period_days?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class EhsQueryDto {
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
}
