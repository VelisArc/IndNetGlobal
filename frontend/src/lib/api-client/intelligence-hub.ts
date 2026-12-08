import { apiClient } from './client';

export interface IntelligenceModule {
  id: string;
  organization_id: string;
  module_type: string;
  display_name: string;
  description: string;
  status: 'active' | 'inactive' | 'processing' | 'error' | 'maintenance';
  configuration: Record<string, any>;
  data_sources: string[];
  output_channels: string[];
  processing_schedule: string;
  last_processed_at: string;
  next_scheduled_at: string;
  health_score: number;
  error_message: string;
  metadata: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface Insight {
  id: string;
  organization_id: string;
  module_type: string;
  insight_type: 'trend' | 'anomaly' | 'opportunity' | 'risk' | 'recommendation' | 'prediction' | 'correlation' | 'benchmark' | 'alert' | 'optimization';
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  status: 'new' | 'acknowledged' | 'in_progress' | 'resolved' | 'dismissed' | 'expired';
  source: 'ai_model' | 'rule_engine' | 'statistical_analysis' | 'user_input' | 'external_feed' | 'cross_module_correlation' | 'predictive_model' | 'simulation';
  title: string;
  description: string;
  summary: string;
  recommendation: string;
  impact_score: number;
  confidence_score: number;
  urgency_score: number;
  data_points: Array<{ label: string; value: number; unit?: string; timestamp?: string }>;
  supporting_evidence: Record<string, any>;
  affected_entities: Array<{ type: string; id: string; name?: string }>;
  related_insights: string[];
  correlation_id: string;
  triggered_by: Record<string, any>;
  valid_from: string;
  valid_until: string;
  acknowledged_by: string;
  acknowledged_at: string;
  resolved_by: string;
  resolved_at: string;
  resolution_notes: string;
  metadata: Record<string, any>;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface CorrelationRule {
  id: string;
  organization_id: string;
  name: string;
  description: string;
  rule_type: 'temporal' | 'causal' | 'statistical' | 'semantic' | 'domain_knowledge' | 'ml_discovered';
  source_modules: string[];
  target_modules: string[];
  conditions: Record<string, any>;
  operators: string[];
  time_window_minutes: number;
  minimum_occurrences: number;
  confidence_threshold: number;
  actions: string[];
  action_config: Record<string, any>;
  is_active: boolean;
  priority: number;
  tags: string[];
  metadata: Record<string, any>;
  created_at: string;
  updated_at: string;
  last_triggered_at: string;
  trigger_count: number;
  success_count: number;
  failure_count: number;
}

export interface DecisionRecord {
  id: string;
  organization_id: string;
  decision_type: 'strategic' | 'tactical' | 'operational' | 'automated' | 'manual_override' | 'escalation';
  status: 'pending' | 'in_review' | 'approved' | 'rejected' | 'executed' | 'rolled_back' | 'expired';
  impact_level: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  rationale: string;
  context: Record<string, any>;
  options_considered: Array<{
    option: string;
    pros: string[];
    cons: string[];
    score: number;
    selected: boolean;
  }>;
  selected_option: string;
  supporting_insights: string[];
  related_insight_id: string;
  decision_maker: string;
  decision_maker_role: string;
  reviewers: Array<{ user_id: string; role: string; decision: string; comments?: string }>;
  approval_threshold: number;
  current_approvals: number;
  execution_plan: Record<string, any>;
  execution_result: Record<string, any>;
  executed_by: string;
  executed_at: string;
  rollback_reason: string;
  rolled_back_by: string;
  rolled_back_at: string;
  kpis_to_track: string[];
  expected_outcome: Record<string, any>;
  actual_outcome: Record<string, any>;
  outcome_measured_at: string;
  confidence_score: number;
  risk_assessment: Record<string, any>;
  metadata: Record<string, any>;
  tags: string[];
  created_at: string;
  updated_at: string;
  due_date: string;
}

export interface ExecutiveBriefing {
  id: string;
  organization_id: string;
  briefing_type: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'ad_hoc' | 'crisis' | 'board' | 'investor';
  status: 'draft' | 'in_review' | 'approved' | 'published' | 'archived';
  title: string;
  subtitle: string;
  period_start: string;
  period_end: string;
  audience: string[];
  executive_summary: string;
  key_highlights: Array<{
    title: string;
    description: string;
    impact: 'high' | 'medium' | 'low';
    trend: 'improving' | 'stable' | 'declining';
    metric?: string;
    value?: number;
    change_pct?: number;
  }>;
  critical_alerts: Array<{
    title: string;
    description: string;
    severity: 'critical' | 'high';
    module: string;
    recommended_action: string;
    deadline?: string;
  }>;
  kpi_dashboard: Record<string, {
    current: number;
    previous: number;
    target: number;
    trend: 'up' | 'down' | 'flat';
    status: 'on_track' | 'at_risk' | 'off_track';
  }>;
  module_summaries: Record<string, {
    status: 'healthy' | 'warning' | 'critical';
    summary: string;
    key_metrics: Record<string, any>;
    top_insights: string[];
  }>;
  risk_landscape: Array<{
    risk_id: string;
    title: string;
    category: string;
    likelihood: 'high' | 'medium' | 'low';
    impact: 'high' | 'medium' | 'low';
    trend: 'increasing' | 'stable' | 'decreasing';
    mitigation_status: 'planned' | 'in_progress' | 'implemented';
  }>;
  opportunities: Array<{
    opportunity_id: string;
    title: string;
    description: string;
    estimated_value: number;
    confidence: number;
    timeline: string;
    required_investment?: number;
  }>;
  strategic_initiatives: Array<{
    initiative_id: string;
    name: string;
    status: 'not_started' | 'in_progress' | 'completed' | 'on_hold';
    progress_pct: number;
    health: 'green' | 'yellow' | 'red';
    owner: string;
    next_milestone: string;
    milestone_date: string;
  }>;
  financial_snapshot: Record<string, any>;
  operational_snapshot: Record<string, any>;
  market_intelligence: Record<string, any>;
  competitive_landscape: Record<string, any>;
  regulatory_updates: Array<{
    regulation: string;
    impact: 'high' | 'medium' | 'low';
    deadline: string;
    status: 'compliant' | 'in_progress' | 'at_risk';
  }>;
  technology_landscape: Record<string, any>;
  talent_insights: Record<string, any>;
  sustainability_metrics: Record<string, any>;
  appendices: Array<{ title: string; content: string; type: 'chart' | 'table' | 'text' | 'link' }>;
  prepared_by: string;
  reviewed_by: string;
  approved_by: string;
  approved_at: string;
  published_at: string;
  distribution_list: string[];
  read_receipts: Array<{ user_id: string; read_at: string }>;
  feedback: Array<{ user_id: string; rating: number; comments: string; submitted_at: string }>;
  metadata: Record<string, any>;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface PredictiveScenario {
  id: string;
  organization_id: string;
  name: string;
  description: string;
  scenario_type: 'what_if' | 'monte_carlo' | 'stress_test' | 'sensitivity' | 'optimization' | 'forecast' | 'contingency';
  scope: 'procurement' | 'inventory' | 'supply_chain' | 'finance' | 'sales' | 'operations' | 'logistics' | 'manufacturing' | 'enterprise_wide' | 'cross_functional';
  status: 'draft' | 'running' | 'completed' | 'failed' | 'archived';
  base_assumptions: Record<string, any>;
  variable_parameters: Array<{
    name: string;
    type: 'continuous' | 'discrete' | 'categorical';
    min?: number;
    max?: number;
    values?: any[];
    distribution?: 'uniform' | 'normal' | 'triangular' | 'beta';
    distribution_params?: Record<string, number>;
    correlation_with?: Array<{ parameter: string; coefficient: number }>;
  }>;
  constraints: Array<{ expression: string; type: 'hard' | 'soft'; penalty?: number }>;
  objectives: Array<{ name: string; expression: string; direction: 'maximize' | 'minimize' | 'target'; weight: number; target_value?: number }>;
  simulation_config: Record<string, any>;
  iterations: number;
  random_seed: number;
  parallel_workers: number;
  timeout_minutes: number;
  results: Record<string, any>;
  summary_statistics: Record<string, any>;
  percentiles: Record<string, Record<string, number>>;
  optimal_parameters: Record<string, any>;
  pareto_frontier: any[];
  sensitivity_analysis: Record<string, any>;
  risk_metrics: Record<string, any>;
  convergence_data: Record<string, any>;
  execution_time_seconds: number;
  completed_iterations: number;
  failed_iterations: number;
  started_at: string;
  completed_at: string;
  error_message: string;
  tags: string[];
  metadata: Record<string, any>;
  is_template: boolean;
  template_id: string;
  version: number;
  parent_scenario_id: string;
  created_at: string;
  updated_at: string;
  shared_with: string[];
  annotations: Array<{ user_id: string; text: string; timestamp: string; parameter_context?: Record<string, any> }>;
}

export interface AnomalyAlert {
  id: string;
  organization_id: string;
  anomaly_type: 'statistical_outlier' | 'pattern_deviation' | 'threshold_breach' | 'trend_reversal' | 'seasonality_break' | 'correlation_breakdown' | 'cluster_anomaly' | 'forecast_error' | 'data_quality' | 'behavioral';
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  status: 'detected' | 'triaged' | 'investigating' | 'confirmed' | 'false_positive' | 'resolved' | 'suppressed';
  detection_method: 'statistical' | 'ml_isolation_forest' | 'ml_autoencoder' | 'ml_lstm' | 'ml_prophet' | 'rule_based' | 'ensemble' | 'human_reported';
  module: string;
  entity_type: string;
  entity_id: string;
  metric_name: string;
  metric_value: number;
  expected_value: number;
  deviation_score: number;
  confidence_score: number;
  historical_context: Record<string, any>;
  contributing_factors: Array<{ factor: string; value: any; weight: number; description: string }>;
  related_anomalies: string[];
  correlation_id: string;
  root_cause_hypothesis: string;
  investigation_notes: string;
  resolution: string;
  detected_at: string;
  triaged_at: string;
  triaged_by: string;
  investigated_at: string;
  investigated_by: string;
  resolved_at: string;
  resolved_by: string;
  suppressed_until: string;
  suppressed_by: string;
  suppression_reason: string;
  notification_sent: boolean;
  notification_channels: string[];
  escalation_level: number;
  escalated_at: string;
  escalated_to: string;
  model_version: string;
  training_data_hash: string;
  feature_importance: Record<string, number>;
  tags: string[];
  metadata: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface AggregatedIntelligence {
  organization_id: string;
  timestamp: string;
  executive_summary: string;
  module_health: Record<string, {
    module: string;
    status: 'healthy' | 'warning' | 'critical' | 'unknown';
    health_score: number;
    key_metrics: Record<string, { value: number; trend: 'up' | 'down' | 'stable'; status: 'good' | 'warning' | 'critical' }>;
    active_insights: number;
    active_anomalies: number;
    last_updated: string;
  }>;
  cross_module_insights: Array<{
    type: 'correlation' | 'tradeoff' | 'synergy' | 'risk_cascade';
    modules: string[];
    description: string;
    impact: 'high' | 'medium' | 'low';
    confidence: number;
    recommendation: string;
  }>;
  kpi_dashboard: {
    financial: Record<string, { current: number; target: number; previous: number; trend: 'improving' | 'stable' | 'declining'; status: 'on_track' | 'at_risk' | 'off_track'; unit: string }>;
    operational: Record<string, { current: number; target: number; previous: number; trend: 'improving' | 'stable' | 'declining'; status: 'on_track' | 'at_risk' | 'off_track'; unit: string }>;
    supply_chain: Record<string, { current: number; target: number; previous: number; trend: 'improving' | 'stable' | 'declining'; status: 'on_track' | 'at_risk' | 'off_track'; unit: string }>;
    customer: Record<string, { current: number; target: number; previous: number; trend: 'improving' | 'stable' | 'declining'; status: 'on_track' | 'at_risk' | 'off_track'; unit: string }>;
    sustainability: Record<string, { current: number; target: number; previous: number; trend: 'improving' | 'stable' | 'declining'; status: 'on_track' | 'at_risk' | 'off_track'; unit: string }>;
  };
  risk_landscape: {
    overall_risk_score: number;
    top_risks: Array<{ id: string; title: string; category: string; score: number; trend: string; mitigation: string }>;
    risk_by_category: Record<string, number>;
    emerging_risks: string[];
  };
  opportunities: Array<{
    id: string;
    title: string;
    description: string;
    estimated_value: number;
    confidence: number;
    timeline: string;
    modules: string[];
    status: 'identified' | 'validated' | 'in_progress' | 'captured';
  }>;
  alerts_summary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    total: number;
    top_alert_modules: string[];
  };
  trends: Array<{
    metric: string;
    module: string;
    direction: 'improving' | 'stable' | 'declining';
    magnitude: number;
    confidence: number;
    forecast: 'continue' | 'accelerate' | 'reverse';
  }>;
}

export class IntelligenceHubApiClient {
  private basePath = '/intelligence-hub';

  // Module Management
  async createModule(data: Partial<IntelligenceModule>): Promise<IntelligenceModule> {
    return apiClient.post(`${this.basePath}/modules`, data);
  }

  async getModules(filters?: { module_type?: string; status?: string; search?: string }): Promise<IntelligenceModule[]> {
    return apiClient.get(`${this.basePath}/modules`, { params: filters });
  }

  async getModuleByType(moduleType: string): Promise<IntelligenceModule> {
    return apiClient.get(`${this.basePath}/modules/${moduleType}`);
  }

  async updateModule(id: string, data: Partial<IntelligenceModule>): Promise<IntelligenceModule> {
    return apiClient.put(`${this.basePath}/modules/${id}`, data);
  }

  async triggerProcessing(modules?: string[], parameters?: Record<string, any>, force = false): Promise<{ triggered: string[] }> {
    return apiClient.post(`${this.basePath}/modules/trigger-processing`, { modules, parameters, force });
  }

  // Insights
  async createInsight(data: Partial<Insight>): Promise<Insight> {
    return apiClient.post(`${this.basePath}/insights`, data);
  }

  async getInsights(
    filters?: {
      module_type?: string;
      insight_type?: string;
      severity?: string;
      status?: string;
      source?: string;
      created_after?: string;
      created_before?: string;
      search?: string;
      tags?: string[];
    },
    limit = 100,
    offset = 0,
  ): Promise<{ data: Insight[]; total: number }> {
    return apiClient.get(`${this.basePath}/insights`, { params: { ...filters, limit, offset } });
  }

  async getInsight(id: string): Promise<Insight> {
    return apiClient.get(`${this.basePath}/insights/${id}`);
  }

  async updateInsight(id: string, data: Partial<Insight>): Promise<Insight> {
    return apiClient.put(`${this.basePath}/insights/${id}`, data);
  }

  async acknowledgeInsight(id: string, acknowledgedBy: string, notes?: string): Promise<Insight> {
    return apiClient.post(`${this.basePath}/insights/${id}/acknowledge`, { acknowledged_by: acknowledgedBy, notes });
  }

  async resolveInsight(id: string, resolvedBy: string, resolutionNotes?: string): Promise<Insight> {
    return apiClient.post(`${this.basePath}/insights/${id}/resolve`, { resolved_by: resolvedBy, resolution_notes: resolutionNotes });
  }

  async getInsightStats(): Promise<any> {
    return apiClient.get(`${this.basePath}/insights/stats/summary`);
  }

  async generateModuleInsights(moduleType: string, timeRange?: { start: string; end: string }): Promise<Insight[]> {
    return apiClient.post(`${this.basePath}/insights/generate/${moduleType}`, timeRange);
  }

  async generateCrossModuleInsights(timeRange?: { start: string; end: string }): Promise<Insight[]> {
    return apiClient.post(`${this.basePath}/insights/generate/cross-module`, timeRange);
  }

  // Correlation Rules
  async createCorrelationRule(data: Partial<CorrelationRule>): Promise<CorrelationRule> {
    return apiClient.post(`${this.basePath}/correlation-rules`, data);
  }

  async getCorrelationRules(filters?: { rule_type?: string; is_active?: boolean; source_modules?: string[]; target_modules?: string[]; search?: string }): Promise<CorrelationRule[]> {
    return apiClient.get(`${this.basePath}/correlation-rules`, { params: filters });
  }

  async updateCorrelationRule(id: string, data: Partial<CorrelationRule>): Promise<CorrelationRule> {
    return apiClient.put(`${this.basePath}/correlation-rules/${id}`, data);
  }

  async deleteCorrelationRule(id: string): Promise<void> {
    return apiClient.delete(`${this.basePath}/correlation-rules/${id}`);
  }

  async getCorrelationRuleStats(): Promise<any> {
    return apiClient.get(`${this.basePath}/correlation-rules/stats/summary`);
  }

  async refreshCorrelationRules(): Promise<{ success: boolean }> {
    return apiClient.post(`${this.basePath}/correlation-rules/refresh`);
  }

  // Decision Records
  async createDecision(data: Partial<DecisionRecord>): Promise<DecisionRecord> {
    return apiClient.post(`${this.basePath}/decisions`, data);
  }

  async getDecisions(
    filters?: { decision_type?: string; status?: string; impact_level?: string; created_after?: string; created_before?: string; search?: string; tags?: string[] },
    limit = 100,
    offset = 0,
  ): Promise<{ data: DecisionRecord[]; total: number }> {
    return apiClient.get(`${this.basePath}/decisions`, { params: { ...filters, limit, offset } });
  }

  async approveDecision(id: string, userId: string, role: string, comments?: string): Promise<DecisionRecord> {
    return apiClient.post(`${this.basePath}/decisions/${id}/approve`, { user_id: userId, role, comments });
  }

  async rejectDecision(id: string, userId: string, role: string, comments: string): Promise<DecisionRecord> {
    return apiClient.post(`${this.basePath}/decisions/${id}/reject`, { user_id: userId, role, comments });
  }

  async executeDecision(id: string, executedBy: string, executionResult?: Record<string, any>): Promise<DecisionRecord> {
    return apiClient.post(`${this.basePath}/decisions/${id}/execute`, { executed_by: executedBy, execution_result: executionResult });
  }

  async rollbackDecision(id: string, rolledBackBy: string, rollbackReason: string): Promise<DecisionRecord> {
    return apiClient.post(`${this.basePath}/decisions/${id}/rollback`, { rolled_back_by: rolledBackBy, rollback_reason: rollbackReason });
  }

  async getDecisionRecommendations(moduleType?: string): Promise<Array<{ decision_id: string; title: string; urgency: number; impact: number; status: string }>> {
    return apiClient.get(`${this.basePath}/decisions/recommendations`, { params: { module: moduleType } });
  }

  async evaluateDecisionOutcome(id: string, actualOutcome: Record<string, any>): Promise<DecisionRecord> {
    return apiClient.post(`${this.basePath}/decisions/${id}/evaluate-outcome`, { actualOutcome });
  }

  async getDecisionAnalytics(): Promise<any> {
    return apiClient.get(`${this.basePath}/decisions/analytics/summary`);
  }

  // Executive Briefings
  async createBriefing(data: Partial<ExecutiveBriefing>): Promise<ExecutiveBriefing> {
    return apiClient.post(`${this.basePath}/briefings`, data);
  }

  async getBriefings(
    filters?: { briefing_type?: string; status?: string; period_start_after?: string; period_end_before?: string; audience?: string[]; search?: string },
    limit = 50,
    offset = 0,
  ): Promise<{ data: ExecutiveBriefing[]; total: number }> {
    return apiClient.get(`${this.basePath}/briefings`, { params: { ...filters, limit, offset } });
  }

  async getBriefing(id: string): Promise<ExecutiveBriefing> {
    return apiClient.get(`${this.basePath}/briefings/${id}`);
  }

  async updateBriefing(id: string, data: Partial<ExecutiveBriefing>): Promise<ExecutiveBriefing> {
    return apiClient.put(`${this.basePath}/briefings/${id}`, data);
  }

  async deleteBriefing(id: string): Promise<void> {
    return apiClient.delete(`${this.basePath}/briefings/${id}`);
  }

  async approveBriefing(id: string, approvedBy: string): Promise<ExecutiveBriefing> {
    return apiClient.post(`${this.basePath}/briefings/${id}/approve`, { approved_by: approvedBy });
  }

  async publishBriefing(id: string, distributionList: string[]): Promise<ExecutiveBriefing> {
    return apiClient.post(`${this.basePath}/briefings/${id}/publish`, { distribution_list: distributionList });
  }

  async generateBriefing(type: string): Promise<ExecutiveBriefing> {
    return apiClient.post(`${this.basePath}/briefings/generate/${type}`);
  }

  async recordReadReceipt(briefingId: string, userId: string): Promise<void> {
    return apiClient.post(`${this.basePath}/briefings/${briefingId}/read`, { userId });
  }

  async addFeedback(briefingId: string, userId: string, rating: number, comments: string): Promise<void> {
    return apiClient.post(`${this.basePath}/briefings/${briefingId}/feedback`, { userId, rating, comments });
  }

  async getBriefingAnalytics(): Promise<any> {
    return apiClient.get(`${this.basePath}/briefings/analytics/summary`);
  }

  // Predictive Scenarios
  async createScenario(data: Partial<PredictiveScenario>): Promise<PredictiveScenario> {
    return apiClient.post(`${this.basePath}/scenarios`, data);
  }

  async getScenarios(
    filters?: { scenario_type?: string; scope?: string; status?: string; is_template?: boolean; created_after?: string; created_before?: string; search?: string; tags?: string[] },
    limit = 50,
    offset = 0,
  ): Promise<{ data: PredictiveScenario[]; total: number }> {
    return apiClient.get(`${this.basePath}/scenarios`, { params: { ...filters, limit, offset } });
  }

  async getScenario(id: string): Promise<PredictiveScenario> {
    return apiClient.get(`${this.basePath}/scenarios/${id}`);
  }

  async updateScenario(id: string, data: Partial<PredictiveScenario>): Promise<PredictiveScenario> {
    return apiClient.put(`${this.basePath}/scenarios/${id}`, data);
  }

  async deleteScenario(id: string): Promise<void> {
    return apiClient.delete(`${this.basePath}/scenarios/${id}`);
  }

  async runScenario(id: string, options?: { iterations?: number; random_seed?: number; override_parameters?: Record<string, any> }): Promise<PredictiveScenario> {
    return apiClient.post(`${this.basePath}/scenarios/${id}/run`, options);
  }

  async abortScenario(id: string): Promise<{ success: boolean }> {
    return apiClient.post(`${this.basePath}/scenarios/${id}/abort`);
  }

  async getScenarioProgress(id: string): Promise<{ progress: number; status: string }> {
    return apiClient.get(`${this.basePath}/scenarios/${id}/progress`);
  }

  async cloneScenario(id: string, name: string): Promise<PredictiveScenario> {
    return apiClient.post(`${this.basePath}/scenarios/${id}/clone`, { name });
  }

  async createTemplate(id: string, name: string): Promise<PredictiveScenario> {
    return apiClient.post(`${this.basePath}/scenarios/${id}/create-template`, { name });
  }

  async compareScenarios(scenarioIds: string[], metrics?: string[]): Promise<any> {
    return apiClient.post(`${this.basePath}/scenarios/compare`, { scenario_ids: scenarioIds, metrics });
  }

  async getScenarioAnalytics(): Promise<any> {
    return apiClient.get(`${this.basePath}/scenarios/analytics/summary`);
  }

  // Anomaly Alerts
  async createAnomaly(data: Partial<AnomalyAlert>): Promise<AnomalyAlert> {
    return apiClient.post(`${this.basePath}/anomalies`, data);
  }

  async getAnomalies(
    filters?: { anomaly_type?: string; severity?: string; status?: string; detection_method?: string; module?: string; entity_type?: string; entity_id?: string; detected_after?: string; detected_before?: string; search?: string; tags?: string[] },
    limit = 100,
    offset = 0,
  ): Promise<{ data: AnomalyAlert[]; total: number }> {
    return apiClient.get(`${this.basePath}/anomalies`, { params: { ...filters, limit, offset } });
  }

  async triageAnomaly(id: string, triagedBy: string, status?: string, notes?: string): Promise<AnomalyAlert> {
    return apiClient.post(`${this.basePath}/anomalies/${id}/triage`, { triaged_by: triagedBy, status, notes });
  }

  async investigateAnomaly(id: string, investigatedBy: string, investigationNotes: string, rootCauseHypothesis?: string): Promise<AnomalyAlert> {
    return apiClient.post(`${this.basePath}/anomalies/${id}/investigate`, { investigated_by: investigatedBy, investigation_notes: investigationNotes, root_cause_hypothesis: rootCauseHypothesis });
  }

  async resolveAnomaly(id: string, resolvedBy: string, resolution: string): Promise<AnomalyAlert> {
    return apiClient.post(`${this.basePath}/anomalies/${id}/resolve`, { resolved_by: resolvedBy, resolution });
  }

  async suppressAnomaly(id: string, suppressedBy: string, suppressedUntil: string, suppressionReason: string): Promise<AnomalyAlert> {
    return apiClient.post(`${this.basePath}/anomalies/${id}/suppress`, { suppressed_by: suppressedBy, suppressed_until: suppressedUntil, suppression_reason: suppressionReason });
  }

  async escalateAnomaly(id: string, escalatedTo: string, notes?: string): Promise<AnomalyAlert> {
    return apiClient.post(`${this.basePath}/anomalies/${id}/escalate`, { escalated_to: escalatedTo, notes });
  }

  async getAnomalyStats(): Promise<any> {
    return apiClient.get(`${this.basePath}/anomalies/stats/summary`);
  }

  async runDetectionCycle(): Promise<any> {
    return apiClient.post(`${this.basePath}/anomalies/detection-cycle`);
  }

  async getDetectionStats(): Promise<any> {
    return apiClient.get(`${this.basePath}/anomalies/detection/stats`);
  }

  // Aggregated Intelligence
  async getAggregatedIntelligence(forceRefresh = false): Promise<AggregatedIntelligence> {
    return apiClient.get(`${this.basePath}/aggregated`, { params: { forceRefresh } });
  }

  async invalidateCache(): Promise<{ success: boolean }> {
    return apiClient.post(`${this.basePath}/aggregated/invalidate`);
  }
}

export const intelligenceHubApi = new IntelligenceHubApiClient();