import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  Min,
  Max,
  IsArray,
  IsObject,
  ValidateNested,
  IsDateString,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AnomalyType, AnomalySeverity, AnomalyStatus, DetectionMethod } from '../entities/anomaly-alert.entity';

export class ContributingFactorDto {
  @IsString()
  factor: string;

  value: any;

  @IsNumber()
  @Min(0)
  @Max(1)
  weight: number;

  @IsString()
  description: string;
}

export class CreateAnomalyAlertDto {
  @IsEnum(AnomalyType)
  anomaly_type: AnomalyType;

  @IsOptional()
  @IsEnum(AnomalySeverity)
  severity?: AnomalySeverity;

  @IsEnum(DetectionMethod)
  detection_method: DetectionMethod;

  @IsString()
  module: string;

  @IsString()
  entity_type: string;

  @IsString()
  entity_id: string;

  @IsString()
  metric_name: string;

  @IsNumber()
  metric_value: number;

  @IsOptional()
  @IsNumber()
  expected_value?: number;

  @IsOptional()
  @IsNumber()
  deviation_score?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  confidence_score?: number;

  @IsOptional()
  @IsObject()
  historical_context?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ContributingFactorDto)
  contributing_factors?: ContributingFactorDto[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  related_anomalies?: string[];

  @IsOptional()
  @IsString()
  correlation_id?: string;

  @IsOptional()
  @IsString()
  root_cause_hypothesis?: string;

  @IsOptional()
  @IsString()
  model_version?: string;

  @IsOptional()
  @IsString()
  training_data_hash?: string;

  @IsOptional()
  @IsObject()
  feature_importance?: Record<string, number>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateAnomalyAlertDto {
  @IsOptional()
  @IsEnum(AnomalySeverity)
  severity?: AnomalySeverity;

  @IsOptional()
  @IsEnum(AnomalyStatus)
  status?: AnomalyStatus;

  @IsOptional()
  @IsString()
  investigation_notes?: string;

  @IsOptional()
  @IsString()
  resolution?: string;

  @IsOptional()
  @IsString()
  root_cause_hypothesis?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class TriageAnomalyDto {
  @IsString()
  @IsUUID()
  triaged_by: string;

  @IsOptional()
  @IsEnum(AnomalyStatus)
  status?: AnomalyStatus;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class InvestigateAnomalyDto {
  @IsString()
  @IsUUID()
  investigated_by: string;

  @IsString()
  investigation_notes: string;

  @IsOptional()
  @IsString()
  root_cause_hypothesis?: string;
}

export class ResolveAnomalyDto {
  @IsString()
  @IsUUID()
  resolved_by: string;

  @IsString()
  resolution: string;
}

export class SuppressAnomalyDto {
  @IsString()
  @IsUUID()
  suppressed_by: string;

  @IsDateString()
  suppressed_until: string;

  @IsString()
  suppression_reason: string;
}

export class EscalateAnomalyDto {
  @IsString()
  @IsUUID()
  escalated_to: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class AnomalyAlertFiltersDto {
  @IsOptional()
  @IsEnum(AnomalyType)
  anomaly_type?: AnomalyType;

  @IsOptional()
  @IsEnum(AnomalySeverity)
  severity?: AnomalySeverity;

  @IsOptional()
  @IsEnum(AnomalyStatus)
  status?: AnomalyStatus;

  @IsOptional()
  @IsEnum(DetectionMethod)
  detection_method?: DetectionMethod;

  @IsOptional()
  @IsString()
  module?: string;

  @IsOptional()
  @IsString()
  entity_type?: string;

  @IsOptional()
  @IsString()
  entity_id?: string;

  @IsOptional()
  @IsDateString()
  detected_after?: string;

  @IsOptional()
  @IsDateString()
  detected_before?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}