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
import { BriefingType, BriefingStatus, BriefingAudience } from '../entities/executive-briefing.entity';

export class KpiDashboardItemDto {
  @IsNumber()
  current: number;

  @IsNumber()
  previous: number;

  @IsNumber()
  target: number;

  @IsEnum(['up', 'down', 'flat'])
  trend: 'up' | 'down' | 'flat';

  @IsEnum(['on_track', 'at_risk', 'off_track'])
  status: 'on_track' | 'at_risk' | 'off_track';
}

export class ModuleSummaryDto {
  @IsEnum(['healthy', 'warning', 'critical'])
  status: 'healthy' | 'warning' | 'critical';

  @IsString()
  summary: string;

  @IsObject()
  key_metrics: Record<string, any>;

  @IsArray()
  @IsString({ each: true })
  top_insights: string[];
}

export class RiskLandscapeItemDto {
  @IsString()
  risk_id: string;

  @IsString()
  title: string;

  @IsString()
  category: string;

  @IsEnum(['high', 'medium', 'low'])
  likelihood: 'high' | 'medium' | 'low';

  @IsEnum(['high', 'medium', 'low'])
  impact: 'high' | 'medium' | 'low';

  @IsEnum(['increasing', 'stable', 'decreasing'])
  trend: 'increasing' | 'stable' | 'decreasing';

  @IsEnum(['planned', 'in_progress', 'implemented'])
  mitigation_status: 'planned' | 'in_progress' | 'implemented';
}

export class OpportunityItemDto {
  @IsString()
  opportunity_id: string;

  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsNumber()
  estimated_value: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  confidence: number;

  @IsString()
  timeline: string;

  @IsOptional()
  @IsNumber()
  required_investment?: number;
}

export class StrategicInitiativeDto {
  @IsString()
  initiative_id: string;

  @IsString()
  name: string;

  @IsEnum(['not_started', 'in_progress', 'completed', 'on_hold'])
  status: 'not_started' | 'in_progress' | 'completed' | 'on_hold';

  @IsNumber()
  @Min(0)
  @Max(100)
  progress_pct: number;

  @IsEnum(['green', 'yellow', 'red'])
  health: 'green' | 'yellow' | 'red';

  @IsString()
  owner: string;

  @IsString()
  next_milestone: string;

  @IsDateString()
  milestone_date: string;
}

export class CreateExecutiveBriefingDto {
  @IsEnum(BriefingType)
  briefing_type: BriefingType;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  subtitle?: string;

  @IsDateString()
  period_start: string;

  @IsDateString()
  period_end: string;

  @IsArray()
  @IsEnum(BriefingAudience, { each: true })
  audience: BriefingAudience[];

  @IsString()
  executive_summary: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  key_highlights?: any[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  critical_alerts?: any[];

  @IsOptional()
  @IsObject()
  kpi_dashboard?: Record<string, KpiDashboardItemDto>;

  @IsOptional()
  @IsObject()
  module_summaries?: Record<string, ModuleSummaryDto>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RiskLandscapeItemDto)
  risk_landscape?: RiskLandscapeItemDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OpportunityItemDto)
  opportunities?: OpportunityItemDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StrategicInitiativeDto)
  strategic_initiatives?: StrategicInitiativeDto[];

  @IsOptional()
  @IsObject()
  financial_snapshot?: Record<string, any>;

  @IsOptional()
  @IsObject()
  operational_snapshot?: Record<string, any>;

  @IsOptional()
  @IsObject()
  market_intelligence?: Record<string, any>;

  @IsOptional()
  @IsObject()
  competitive_landscape?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  regulatory_updates?: any[];

  @IsOptional()
  @IsObject()
  technology_landscape?: Record<string, any>;

  @IsOptional()
  @IsObject()
  talent_insights?: Record<string, any>;

  @IsOptional()
  @IsObject()
  sustainability_metrics?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  appendices?: any[];

  @IsOptional()
  @IsString()
  @IsUUID()
  prepared_by?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  distribution_list?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class UpdateExecutiveBriefingDto {
  @IsOptional()
  @IsEnum(BriefingStatus)
  status?: BriefingStatus;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  subtitle?: string;

  @IsOptional()
  @IsString()
  executive_summary?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  key_highlights?: any[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  critical_alerts?: any[];

  @IsOptional()
  @IsObject()
  kpi_dashboard?: Record<string, KpiDashboardItemDto>;

  @IsOptional()
  @IsObject()
  module_summaries?: Record<string, ModuleSummaryDto>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ApproveBriefingDto {
  @IsString()
  @IsUUID()
  approved_by: string;
}

export class PublishBriefingDto {
  @IsArray()
  @IsString({ each: true })
  distribution_list: string[];
}

export class ExecutiveBriefingFiltersDto {
  @IsOptional()
  @IsEnum(BriefingType)
  briefing_type?: BriefingType;

  @IsOptional()
  @IsEnum(BriefingStatus)
  status?: BriefingStatus;

  @IsOptional()
  @IsDateString()
  period_start_after?: string;

  @IsOptional()
  @IsDateString()
  period_end_before?: string;

  @IsOptional()
  @IsArray()
  @IsEnum(BriefingAudience, { each: true })
  audience?: BriefingAudience[];

  @IsOptional()
  @IsString()
  search?: string;
}