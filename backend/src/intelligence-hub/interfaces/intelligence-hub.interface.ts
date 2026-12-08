export interface IntelligenceEvent {
  type: IntelligenceEventType;
  organization_id: string;
  module: string;
  timestamp: Date;
  payload: Record<string, any>;
  correlation_id?: string;
}

export enum IntelligenceEventType {
  MODULE_PROCESSING_STARTED = 'module_processing_started',
  MODULE_PROCESSING_COMPLETED = 'module_processing_completed',
  MODULE_PROCESSING_FAILED = 'module_processing_failed',
  INSIGHT_CREATED = 'insight_created',
  INSIGHT_ACKNOWLEDGED = 'insight_acknowledged',
  INSIGHT_RESOLVED = 'insight_resolved',
  ANOMALY_DETECTED = 'anomaly_detected',
  ANOMALY_TRIAGED = 'anomaly_triaged',
  ANOMALY_INVESTIGATED = 'anomaly_investigated',
  ANOMALY_RESOLVED = 'anomaly_resolved',
  ANOMALY_ESCALATED = 'anomaly_escalated',
  CORRELATION_TRIGGERED = 'correlation_triggered',
  DECISION_CREATED = 'decision_created',
  DECISION_APPROVED = 'decision_approved',
  DECISION_REJECTED = 'decision_rejected',
  DECISION_EXECUTED = 'decision_executed',
  DECISION_ROLLED_BACK = 'decision_rolled_back',
  BRIEFING_GENERATED = 'briefing_generated',
  BRIEFING_APPROVED = 'briefing_approved',
  BRIEFING_PUBLISHED = 'briefing_published',
  SCENARIO_STARTED = 'scenario_started',
  SCENARIO_COMPLETED = 'scenario_completed',
  SCENARIO_FAILED = 'scenario_failed',
  AGGREGATION_REFRESHED = 'aggregation_refreshed',
}

export interface IntelligenceModuleConfig {
  module_type: string;
  enabled: boolean;
  processing_schedule?: string;
  data_sources: string[];
  output_channels: string[];
  anomaly_detection: {
    enabled: boolean;
    sensitivity: 'low' | 'medium' | 'high';
    methods: string[];
  };
  trend_analysis: {
    enabled: boolean;
    lookback_days: number;
  };
  correlation_analysis: {
    enabled: boolean;
    min_confidence: number;
  };
  predictive_modeling: {
    enabled: boolean;
    horizon_days: number;
  };
  alerting: {
    enabled: boolean;
    channels: string[];
  };
}

export interface CrossModuleInsight {
  type: 'correlation' | 'tradeoff' | 'synergy' | 'risk_cascade';
  modules: string[];
  description: string;
  impact: 'high' | 'medium' | 'low';
  confidence: number;
  recommendation: string;
}

export interface AggregatedIntelligence {
  organization_id: string;
  timestamp: Date;
  executive_summary: string;
  module_health: Record<string, ModuleHealth>;
  cross_module_insights: CrossModuleInsight[];
  kpi_dashboard: KPIDashboard;
  risk_landscape: RiskLandscape;
  opportunities: Opportunity[];
  alerts_summary: AlertsSummary;
  trends: TrendAnalysis[];
}

export interface ModuleHealth {
  module: string;
  status: 'healthy' | 'warning' | 'critical' | 'unknown';
  health_score: number;
  key_metrics: Record<string, { value: number; trend: 'up' | 'down' | 'stable'; status: 'good' | 'warning' | 'critical' }>;
  active_insights: number;
  active_anomalies: number;
  last_updated: Date;
}

export interface KPIDashboard {
  financial: Record<string, KPIValue>;
  operational: Record<string, KPIValue>;
  supply_chain: Record<string, KPIValue>;
  customer: Record<string, KPIValue>;
  sustainability: Record<string, KPIValue>;
}

export interface KPIValue {
  current: number;
  target: number;
  previous: number;
  trend: 'improving' | 'stable' | 'declining';
  status: 'on_track' | 'at_risk' | 'off_track';
  unit: string;
}

export interface RiskLandscape {
  overall_risk_score: number;
  top_risks: Array<{ id: string; title: string; category: string; score: number; trend: string; mitigation: string }>;
  risk_by_category: Record<string, number>;
  emerging_risks: string[];
}

export interface Opportunity {
  id: string;
  title: string;
  description: string;
  estimated_value: number;
  confidence: number;
  timeline: string;
  modules: string[];
  status: 'identified' | 'validated' | 'in_progress' | 'captured';
}

export interface AlertsSummary {
  critical: number;
  high: number;
  medium: number;
  low: number;
  total: number;
  top_alert_modules: string[];
}

export interface TrendAnalysis {
  metric: string;
  module: string;
  direction: 'improving' | 'stable' | 'declining';
  magnitude: number;
  confidence: number;
  forecast: 'continue' | 'accelerate' | 'reverse';
}

export interface DecisionContext {
  organization_id: string;
  decision_type: string;
  scope: string[];
  constraints: Record<string, any>;
  objectives: Array<{ name: string; weight: number; target?: number }>;
  stakeholders: Array<{ user_id: string; role: string; authority: 'decide' | 'consult' | 'inform' }>;
}

export interface DecisionOption {
  id: string;
  name: string;
  description: string;
  pros: string[];
  cons: string[];
  estimated_impact: Record<string, number>;
  confidence: number;
  risk_score: number;
  cost_estimate: number;
  timeline_days: number;
  dependencies: string[];
}

export interface DecisionAnalysis {
  recommended_option: string;
  option_scores: Record<string, number>;
  sensitivity_analysis: Record<string, any>;
  risk_assessment: Record<string, any>;
  implementation_roadmap: Array<{ phase: string; actions: string[]; timeline: string; owner: string }>;
  kpis_to_track: string[];
  go_no_go_criteria: string[];
}

export interface ScenarioSimulationConfig {
  iterations: number;
  parameters: Record<string, any>;
  constraints: any[];
  objectives: any[];
}

export interface SimulationResult {
  iterations_completed: number;
  iterations_failed: number;
  results: any[];
  summary_statistics: Record<string, any>;
  percentiles: Record<string, Record<string, number>>;
  optimal_parameters: Record<string, any>;
  pareto_frontier: any[];
  sensitivity_analysis: Record<string, any>;
  risk_metrics: Record<string, any>;
  convergence_data: Record<string, any>;
  execution_time_seconds: number;
}

export interface AnomalyDetectionConfig {
  module: string;
  entity_types: string[];
  metrics: Array<{
    name: string;
    methods: string[];
    thresholds: Record<string, number>;
    lookback_periods: number[];
    seasonality: boolean;
  }>;
  ml_models: string[];
  correlation_rules: string[];
}

export interface AnomalyDetectionResult {
  anomalies: Array<{
    anomaly_type: string;
    severity: string;
    entity_type: string;
    entity_id: string;
    metric_name: string;
    metric_value: number;
    expected_value: number;
    deviation_score: number;
    confidence_score: number;
    contributing_factors: any[];
    root_cause_hypothesis: string;
    detection_method: string;
    model_version?: string;
  }>;
  processing_time_ms: number;
  records_analyzed: number;
}