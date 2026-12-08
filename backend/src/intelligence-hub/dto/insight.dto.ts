import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  Min,
  Max,
  IsArray,
  ValidateNested,
  IsObject,
  IsDateString,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';
import { InsightType, InsightSeverity, InsightStatus, InsightSource } from '../entities/insight.entity';

export class InsightDataPointDto {
  @IsString()
  label: string;

  @IsNumber()
  value: number;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsDateString()
  timestamp?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class InsightEvidenceDto {
  @IsString()
  source: string;

  @IsString()
  type: string;

  @IsObject()
  data: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  confidence?: number;
}

export class AffectedEntityDto {
  @IsString()
  type: string;

  @IsString()
  id: string;

  @IsOptional()
  @IsString()
  name?: string;
}

export class CreateInsightDto {
  @IsString()
  @IsEnum(['procurement', 'inventory', 'supply_chain', 'finance', 'sales', 'operations', 'hr', 'risk', 'compliance', 'sustainability', 'customer', 'logistics', 'manufacturing', 'quality', 'project'])
  module_type: string;

  @IsString()
  @IsEnum(InsightType)
  insight_type: InsightType;

  @IsOptional()
  @IsEnum(InsightSeverity)
  severity?: InsightSeverity;

  @IsOptional()
  @IsEnum(InsightStatus)
  status?: InsightStatus;

  @IsString()
  @IsEnum(InsightSource)
  source: InsightSource;

  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  recommendation?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  impact_score?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  confidence_score?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  urgency_score?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InsightDataPointDto)
  data_points?: InsightDataPointDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => InsightEvidenceDto)
  supporting_evidence?: InsightEvidenceDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AffectedEntityDto)
  affected_entities?: AffectedEntityDto[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  related_insights?: string[];

  @IsOptional()
  @IsString()
  correlation_id?: string;

  @IsOptional()
  @IsObject()
  triggered_by?: Record<string, any>;

  @IsOptional()
  @IsDateString()
  valid_from?: string;

  @IsOptional()
  @IsDateString()
  valid_until?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class UpdateInsightDto {
  @IsOptional()
  @IsEnum(InsightSeverity)
  severity?: InsightSeverity;

  @IsOptional()
  @IsEnum(InsightStatus)
  status?: InsightStatus;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  recommendation?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  impact_score?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  confidence_score?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class AcknowledgeInsightDto {
  @IsString()
  @IsUUID()
  acknowledged_by: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class ResolveInsightDto {
  @IsString()
  @IsUUID()
  resolved_by: string;

  @IsOptional()
  @IsString()
  resolution_notes?: string;
}

export class InsightFiltersDto {
  @IsOptional()
  @IsString()
  @IsEnum(['procurement', 'inventory', 'supply_chain', 'finance', 'sales', 'operations', 'hr', 'risk', 'compliance', 'sustainability', 'customer', 'logistics', 'manufacturing', 'quality', 'project'])
  module_type?: string;

  @IsOptional()
  @IsEnum(InsightType)
  insight_type?: InsightType;

  @IsOptional()
  @IsEnum(InsightSeverity)
  severity?: InsightSeverity;

  @IsOptional()
  @IsEnum(InsightStatus)
  status?: InsightStatus;

  @IsOptional()
  @IsEnum(InsightSource)
  source?: InsightSource;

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