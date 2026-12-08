import {
  LeapStep,
  AssessmentStatus,
  BiomeType,
  EcosystemAsset,
  Dependency,
  Impact,
  RiskMetric,
} from '../entities';

export class CreateNbrAssessmentDto {
  assessment_reference: string;
  leap_step: LeapStep;
  site_name: string;
  biome: BiomeType;
  country_code?: string;
  latitude?: number;
  longitude?: number;
  area_hectares?: number;
  assessment_date: string;
  ecosystem_assets?: EcosystemAsset[];
  dependencies?: Dependency[];
  impacts?: Impact[];
  risk_metrics?: RiskMetric[];
  key_findings?: string;
  recommended_actions?: Array<{ action: string; priority: 'low' | 'medium' | 'high' | 'critical'; owner?: string; due_date?: string }>;
}

export class UpdateNbrAssessmentDto {
  assessment_reference?: string;
  leap_step?: LeapStep;
  site_name?: string;
  biome?: BiomeType;
  country_code?: string;
  latitude?: number;
  longitude?: number;
  area_hectares?: number;
  assessment_date?: string;
  status?: AssessmentStatus;
  ecosystem_assets?: EcosystemAsset[];
  dependencies?: Dependency[];
  impacts?: Impact[];
  risk_metrics?: RiskMetric[];
  key_findings?: string;
  recommended_actions?: Array<{ action: string; priority: 'low' | 'medium' | 'high' | 'critical'; owner?: string; due_date?: string }>;
}

export class AddBiodiversityMetricDto {
  metric_name: string;
  value: number;
  unit: string;
  metric_date: string;
  source?: string;
  metadata?: Record<string, unknown>;
}

export class RiskRegisterDto {
  risk_title: string;
  description: string;
  biome: BiomeType;
  risk_driver: string;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  affected_assets?: string[];
  mitigation_actions?: Array<{ action: string; owner: string; due_date: string; completed: boolean }>;
  inherent_score?: number;
  residual_score?: number;
  review_date?: string;
}

export class NbrAssessmentQueryDto {
  status?: AssessmentStatus;
  leap_step?: LeapStep;
  biome?: BiomeType;
  country_code?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export class NbrSummaryDto {
  total_assessments: number;
  by_status: Record<string, number>;
  by_leap_step: Record<string, number>;
  by_biome: Record<string, number>;
  average_nature_risk_score: number;
  average_biodiversity_impact_score: number;
  high_critical_risks: number;
}
