/**
 * Risk Radar Type Definitions
 * Comprehensive types for risk assessment, early warnings, portfolio analytics
 * Built as part of the Massive Ecosystem Expansion Cycle 2026-12
 */

// ==================== CORE RISK TYPES ====================

export type RiskStatus = 'open' | 'mitigating' | 'closed' | 'dismissed' | 'failed' | 'resolved';
export type RiskSeverityBand = 'low' | 'medium' | 'high' | 'critical';
export type RiskCategory = 'operational' | 'financial' | 'reputational' | 'compliance' | 'strategic' | 'supply_chain' | 'cyber' | 'market' | 'regulatory' | 'environmental' | 'legal' | 'execution';
export type RiskTier = 'tier_1' | 'tier_2' | 'tier_3';
export type RiskPhase = 'emergence' | 'growth' | 'mature' | 'retirement';

export interface RiskRadarRisk {
  id: string;
  organization_id?: string;
  title: string;
  description?: string;
  status: RiskStatus;
  severity_band: RiskSeverityBand;
  category: RiskCategory;
  tier: RiskTier;
  probability: number;
  impact: number;
  exposure: number;
  owner_user_id?: string;
  created_at: string;
  updated_at: string;
  mitigation_plan?: {
    steps: Array<{ description: string; owner: string; due_date?: string; status: 'pending' | 'in_progress' | 'completed' }>;
    due_date?: string;
    budget?: number;
  };
  lifecycle_phase?: RiskPhase;
  related_risks?: string[];
  external_references?: string[];
  notes?: string[];
}

export interface RiskIndicator {
  id: string;
  risk_id: string;
  code: string;
  name: string;
  kind: string;
  source_type: string;
  direction: 'positive' | 'negative' | 'neutral';
  score: number;
  trend: 'rising' | 'falling' | 'stable';
  variance: number;
  measurement_unit: string;
  threshold: {
    low: number;
    medium: number;
    high: number;
  };
  value_at?: string;
  created_at: string;
  updated_at: string;
}

// ==================== EARLY WARNING SYSTEM ====================

export interface EarlyWarning {
  id: string;
  organization_id?: string;
  alert_type: string;
  risk_id?: string;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  trigger_value: number;
  threshold: number;
  current_value: number;
  trend: 'rising' | 'falling' | 'stable';
  affected_entities?: Array<{ type: string; id: string; name: string }>;
  suggested_actions?: string[];
  acknowledged_by?: string;
  acknowledged_at?: string;
  resolved: boolean;
  resolved_at?: string;
  resolution_notes?: string;
  created_at: string;
  updated_at: string;
}

export interface Watchlist {
  id: string;
  organization_id?: string;
  name: string;
  description?: string;
  items: Array<{ type: string; id: string; name: string }>;
  owner_user_id?: string;
  created_at: string;
  updated_at: string;
}

// ==================== PORTFOLIO ANALYTICS ====================

export interface PortfolioExposure {
  category: string;
  total_exposure: number;
  exposure_percentage: number;
  risk_count: number;
  trending: 'increasing' | 'decreasing' | 'stable';
  top_risks: Array<{ risk_id: string; title: string; exposure: number }>;
}

export interface RiskConcentration {
  category?: string;
  by_tier: Array<{ tier: string; count: number; percentage: number; avg_exposure: number }>;
  by_severity: Array<{ band: string; count: number; percentage: number }>;
  by_status: Array<{ status: string; count: number; percentage: number }>;
  concentration_score: number;
  recommendations: string[];
}

export interface RiskKriDashboard {
  organization_id?: string;
  indicators: Array<
    | { code: string; name: string; current: number; target: number; status: 'healthy' | 'warning' | 'critical' }
    | { code: string; name: string; values: number[]; trend: string; health: 'good' | 'degraded' | 'critical' }
  >;
  health_score: number;
  last_updated: string;
}

// ==================== MITIGATION ACTIONS ====================

export interface MitigationAction {
  id: string;
  risk_id: string;
  description: string;
  owner_user_id?: string;
  assignee_user_id?: string;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled' | 'blocked';
  priority: 'low' | 'medium' | 'high' | 'critical';
  due_date?: string;
  completed_at?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

// ==================== RISK REPORTS ====================

export interface RiskRegisterEntry {
  risk_id: string;
  title: string;
  category: string;
  owner_user_id?: string;
  probability: number;
  impact: number;
  exposure: number;
  severity_band: string;
  status: string;
  next_review_date?: string;
  mitigation_status: string;
  last_assessed_at?: string;
}

export interface RiskRegister {
  generated_at: string;
  period_start?: string;
  period_end?: string;
  entries: RiskRegisterEntry[];
  summary: {
    total_risks: number;
    by_status: Record<string, number>;
    by_category: Record<string, number>;
    by_severity: Record<string, number>;
    avg_exposure: number;
    high_risk_count: number;
  };
}

export interface RiskReportGenerationParams {
  period_start?: string;
  period_end?: string;
  include_open_only?: boolean;
  categories?: string[];
  format?: 'json' | 'csv' | 'pdf';
}

// ==================== ASSESSMENT TYPES ====================

export type AssessmentTrigger = 'scheduled' | 'manual' | 'kpi_threshold' | 'external_analyzer' | 'event';
export type AssessmentScope = 'item' | 'portfolio' | 'organization';

export interface RiskAssessment {
  id: string;
  risk_id?: string;
  trigger: AssessmentTrigger;
  scope: AssessmentScope;
  performed_by_id?: string;
  performed_at: string;
  probability?: number;
  impact?: number;
  exposure?: number;
  notes?: string;
  changes?: Array<{ field: string; old_value: unknown; new_value: unknown }>;
  created_at: string;
  updated_at: string;
}

// ==================== INDICATOR TYPES ====================

export type IndicatorKind = 'metric' | 'count' | 'ratio' | 'boolean' | 'score' | 'event_count' | 'time_series' | 'category_distribution';
export type IndicatorSourceType = 'internal_metric' | 'external_api' | 'manual_input' | 'automated_calculation' | 'third_party';
export interface IndicatorDefinition {
  code: string;
  name: string;
  kind: IndicatorKind;
  source_type: IndicatorSourceType;
  direction: 'positive' | 'negative' | 'neutral';
  unit: string;
  description: string;
  thresholds: {
    green: number;
    yellow: number;
    red: number;
  };
}

// ==================== RISK MANAGEMENT METRICS ====================

export interface RiskHeatmapDataPoint {
  x: number;
  y: number;
  intensity: number;
  label: string;
}

export interface DaysOfSupply {
  current_avg: number;
  by_category: Record<string, number>;
  risks: Array<{ item_id: string; days_supply: number; risk_level: string }>;
}

export interface SupplyChainRisk {
  supplier_id: string;
  name: string;
  risk_score: number;
  issues: string[];
}

export interface FinancialRisk {
  exposure_type: string;
  amount: number;
  currency: string;
  risk_pct: number;
}