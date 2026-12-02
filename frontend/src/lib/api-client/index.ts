export { APIClient, createAPIClient } from './client';
export type { APIError, PaginatedResponse, APIClientConfig } from './client';

// Export advanced module API clients
export { ControlTowerAPI, controlTowerAPI } from './control-tower';
export { AIDecisionIntelligenceAPI, aiDecisionIntelligenceAPI } from './ai-decision-intelligence';
export { RiskRadarAPI, riskRadarAPI } from './risk-radar';

// Export types
export type {
  Shipment,
  ShipmentAlert,
  Milestone,
  ShipmentDocument,
  RiskAssessment,
  RiskFactor,
  KPIMetrics,
  CarrierPerformance,
  LanePerformance,
  NetworkNode,
  WeatherAlert,
  CustomsAlert,
  ControlTowerFilters,
} from './control-tower';

export type {
  DecisionInsight,
  ModelPerformance,
  DecisionRequest,
  AlternativeOption,
  AIInsightRequest,
  AIInsightResponse,
  ModelExecutionResult,
} from './ai-decision-intelligence';

export type {
  RiskEvent,
  RiskTimeline,
  EarlyWarning,
  RiskCategory,
  Indicator,
  RiskMetric,
  Threat,
  RiskDashboardData,
  RiskFilters,
} from './risk-radar';

export type {
  DecisionInsight as AIDecisionInsight,
  ModelPerformance as AIModelPerformance,
  DecisionRequest as AIRequest,
} from './ai-decision-intelligence';

export type {
  RiskEvent as RadarRiskEvent,
  EarlyWarning as RadarEarlyWarning,
  RiskCategory as RadarRiskCategory,
} from './risk-radar';
