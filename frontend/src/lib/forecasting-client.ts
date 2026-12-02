/**
 * Advanced Forecasting API Client
 * Comprehensive API for demand forecasting, inventory optimization, and supply chain intelligence
 * Built as part of the Massive Ecosystem Expansion Cycle 2026-12
 */

import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from './api';

// ==================== TYPE DEFINITIONS ====================

export interface DemandForecastInput {
  item_id: string;
  lookback_months?: number;
  forecast_horizon_months?: number;
  model?: 'holt' | 'wma' | 'exponential_smoothing' | 'seasonal_decomposition' | 'arima';
  external_factors?: Array<{
    factor: string;
    weight: number;
  }>;
  manual_adjustment?: number;
}

export interface DemandForecastPoint {
  period: number;
  period_key: string;
  value: number;
  lower: number;
  upper: number;
  seasonal_factor: number;
}

export interface DemandForecastResult {
  id: string;
  organization_id: string;
  item_id: string;
  warehouse_id?: string;
  run_id: string;
  sku: string;
  item_name: string;
  model: 'holt' | 'wma' | 'exponential_smoothing' | 'seasonal_decomposition' | 'arima';
  grade: 'reliable' | 'provisional' | 'weak';
  status: 'fresh' | 'superseded';
  currency: string;
  history_periods: number;
  horizon: number;
  points: DemandForecastPoint[];
  base_demand: number;
  sigma: number;
  trend: number;
  seasonal_factors: number[];
  seasonal_confidence: number;
  backtest?: {
    mape: number;
    bias: number;
    hit_rate: number;
    periods: number;
  };
  manual_adjustment: number;
  notes: string;
  run_at: string;
  created_at: string;
  updated_at: string;
}

export interface ReorderRecommendation {
  id: string;
  organization_id: string;
  recommendation_number: string;
  forecast_id: string;
  item_id: string;
  warehouse_id?: string;
  sku: string;
  item_name: string;
  status: 'pending' | 'accepted' | 'rejected' | 'converted' | 'expired';
  needed_by: string;
  suggested_quantity: number;
  reorder_point: number;
  safety_stock: number;
  cycle_stock: number;
  economic_order_quantity: number;
  unit_cost: number;
  estimated_cost: number;
  projected_stock: number;
  cover_periods: number;
  priority: 'critical' | 'high' | 'medium' | 'low';
  confidence: number;
  mape?: number;
  currency: string;
  adjustments: string[];
  rationale: string;
  decided_by?: string;
  decided_by_name?: string;
  decided_at?: string;
  decision_reason?: string;
  converted_po_id?: string;
  converted_po_number?: string;
  created_at: string;
  updated_at: string;
}

export interface ForecastingPolicy {
  id: string;
  organization_id: string;
  service_level: number;
  review_period: number;
  horizon: number;
  history_window: number;
  ordering_cost: number;
  holding_rate: number;
  default_lead_time: number;
  min_demand_threshold: number;
  min_cover_periods: number;
  currency: string;
  auto_recommend: boolean;
  paused: boolean;
  last_sweep_at?: string;
  item_overrides?: ItemPolicyOverride[];
  created_at: string;
  updated_at: string;
}

export interface ItemPolicyOverride {
  item_id: string;
  service_level?: number;
  review_period?: number;
  lead_time?: number;
  sigma_lead_time?: number;
  ordering_cost?: number;
  holding_rate?: number;
  model?: 'holt' | 'wma';
  horizon?: number;
  manual_adjustment?: number;
  enabled?: boolean;
}

export interface InventoryOptimizationResult {
  item_id: string;
  recommended_quantity: number;
  reorder_point: number;
  safety_stock: number;
  economic_order_quantity: number;
  total_cost: number;
  holding_cost: number;
  ordering_cost: number;
}

export interface SimulationResult {
  scenario_name: string;
  original_forecast: {
    date: string;
    predicted: number;
  }[];
  simulated_forecast: {
    date: string;
    predicted: number;
  }[];
  impact_analysis: {
    total_variance: number;
    stockout_risk: number;
    excess_inventory_risk: number;
  };
}

export interface WhatIfScenario {
  scenario: string;
  parameters: Record<string, any>;
  horizon?: number;
}

export interface WhatIfAnalysisResult {
  scenario: string;
  impact_score: number;
  recommended_actions: string[];
  affected_items: Array<{
    item_id: string;
    sku: string;
    name: string;
    current_stock: number;
    projected_stock: number;
    variance: number;
  }>;
}

export interface ModelTrainingParams {
  item_ids?: string[];
  model_type?: 'holt' | 'wma' | 'arima' | 'ensemble';
  features?: string[];
  training_window?: number;
  horizon?: number;
}

export interface ModelPerformance {
  model_id: string;
  model_type: string;
  mape: number;
  bias: number;
  accuracy: number;
  last_trained: string;
  training_points: number;
  features_used: string[];
}

export interface FeatureImportanceItem {
  feature: string;
  importance: number;
  weight: number;
}

export interface ConfidenceIntervalResult {
  item_id: string;
  forecast_horizon: number;
  confidence_intervals: Array<{
    period: number;
    date: string;
    lower: number;
    predicted: number;
    upper: number;
    confidence_level: number;
  }>;
  service_level: number;
}

export interface SupplyDemandGapItem {
  item_id: string;
  current_stock: number;
  projected_demand: number;
  gap: number;
  gap_percentage: number;
  urgency: 'critical' | 'high' | 'normal' | 'low';
  recommended_action: string;
  safety_stock?: number;
  days_of_supply?: number;
  reorder_point?: number;
}

export interface ForecastRunResult {
  run_id: string;
  forecasts: DemandForecastResult[];
  recommendations: ReorderRecommendation[];
  skipped: number;
}

// ==================== FORECASTING API CLIENT ====================

export const forecastingApiClient = {
  // ==================== POLICY MANAGEMENT ====================

  getPolicy: (): Promise<ForecastingPolicy> =>
    apiGet<ForecastingPolicy>('/private/forecasting/policy'),

  updatePolicy: (data: Partial<ForecastingPolicy>): Promise<ForecastingPolicy> =>
    apiPut<ForecastingPolicy>('/private/forecasting/policy', data),

  // ==================== FORECAST GENERATION ====================

  runForecastForItem: (itemId: string, horizon?: number): Promise<DemandForecastResult> =>
    apiPost<DemandForecastResult>(`/private/forecasting/items/${itemId}/forecast`, { horizon }),

  runForecastSweep: (horizon?: number): Promise<ForecastRunResult> =>
    apiPost<ForecastRunResult>('/private/forecasting/sweep', { horizon }),

  getForecast: (forecastId: string): Promise<DemandForecastResult> =>
    apiGet<DemandForecastResult>(`/private/forecasting/forecasts/${forecastId}`),

  listForecasts: (filters?: { itemId?: string; grade?: string; limit?: number }): Promise<DemandForecastResult[]> =>
    apiGet<DemandForecastResult[]>('/private/forecasting/forecasts', filters),

  // ==================== RECOMMENDATIONS ====================

  listRecommendations: (filters?: { status?: string; priority?: string; limit?: number }): Promise<ReorderRecommendation[]> =>
    apiGet<ReorderRecommendation[]>('/private/forecasting/recommendations', filters),

  decideRecommendation: (recommendationId: string, decision: 'accept' | 'reject', reason?: string): Promise<ReorderRecommendation> =>
    apiPost<ReorderRecommendation>(`/private/forecasting/recommendations/${recommendationId}/decision`, { decision, reason }),

  // ==================== INVENTORY OPTIMIZATION ====================

  getInventoryOptimization: (itemId?: string): Promise<InventoryOptimizationResult[]> =>
    apiGet<InventoryOptimizationResult[]>('/private/forecasting/inventory-optimization', { itemId }),

  optimizeInventory: (params: { item_ids?: string[]; item_id?: string; constraints?: Record<string, any> }): Promise<InventoryOptimizationResult[]> =>
    apiPost<InventoryOptimizationResult[]>('/private/forecasting/inventory-optimization', params),

  optimizeReorder: (itemId: string): Promise<ReorderRecommendation> =>
    apiPost<ReorderRecommendation>(`/private/forecasting/items/${itemId}/optimize-reorder`, {}),

  // ==================== ACCURACY & BIAS ANALYSIS ====================

  getForecastAccuracy: (itemId: string): Promise<{
    mape: number;
    bias: number;
    accuracy: number;
    historical_accuracy: number;
  }> =>
    apiGet<{ mape: number; bias: number; accuracy: number; historical_accuracy: number }>(`/private/forecasting/accuracy/${itemId}`),

  getForecastBias: (itemId: string): Promise<{
    overall_bias: number;
    bias_by_period: Array<{ period: string; bias: number }>;
    recommendations: string[];
  }> =>
    apiGet<{ overall_bias: number; bias_by_period: Array<{ period: string; bias: number }>; recommendations: string[] }>(`/private/forecasting/bias/${itemId}`),

  // ==================== SEASONALITY ANALYSIS ====================

  analyzeSeasonality: (itemId: string): Promise<{
    is_seasonal: boolean;
    seasonal_strength: number;
    period: number;
    seasonal_factors: number[];
    confidence: number;
  }> =>
    apiGet<{ is_seasonal: boolean; seasonal_strength: number; period: number; seasonal_factors: number[]; confidence: number }>(`/private/forecasting/seasonality/${itemId}`),

  // ==================== SIMULATION ====================

  runSimulation: (itemId: string, scenario: WhatIfScenario): Promise<SimulationResult> =>
    apiPost<SimulationResult>(`/private/forecasting/items/${itemId}/simulate`, scenario),

  // ==================== WHAT-IF ANALYSIS ====================

  runWhatIfAnalysis: (scenario: WhatIfScenario): Promise<WhatIfAnalysisResult> =>
    apiGet<WhatIfAnalysisResult>('/private/forecasting/what-if-analysis', {
      scenario: scenario.scenario,
      parameters: JSON.stringify(scenario.parameters),
      horizon: scenario.horizon
    }),

  // ==================== SUPPLY-DEMAND GAP ANALYSIS ====================

  analyzeSupplyDemandGap: (itemId?: string): Promise<SupplyDemandGapItem[]> =>
    apiGet<SupplyDemandGapItem[]>('/private/forecasting/supply-demand-gap', { itemId }),

  // ==================== MODEL TRAINING & PERFORMANCE ====================

  trainForecastModel: (params: ModelTrainingParams): Promise<{ model_id: string; status: string; message: string }> =>
    apiPost<{ model_id: string; status: string; message: string }>('/private/forecasting/model-training', params),

  getModelPerformance: (modelId: string): Promise<ModelPerformance> =>
    apiGet<ModelPerformance>(`/private/forecasting/model-performance/${modelId}`),

  getFeatureImportance: (itemId: string): Promise<FeatureImportanceItem[]> =>
    apiGet<FeatureImportanceItem[]>(`/private/forecasting/feature-importance/${itemId}`),

  getConfidenceIntervals: (itemId: string, horizon?: number): Promise<ConfidenceIntervalResult> =>
    apiGet<ConfidenceIntervalResult>(`/private/forecasting/confidence-intervals/${itemId}`, { horizon }),

  // ==================== SUMMARY & DASHBOARD ====================

  getForecastingSummary: (): Promise<{
    policy: ForecastingPolicy;
    forecasts_tracked: number;
    open_recommendations: number;
    open_value: number;
    high_priority: number;
    average_mape: number | null;
    next_needed_by: string | null;
  }> =>
    apiGet<{ policy: ForecastingPolicy; forecasts_tracked: number; open_recommendations: number; open_value: number; high_priority: number; average_mape: number | null; next_needed_by: string | null }>('/private/forecasting/summary'),

  // ==================== BULK OPERATIONS ====================

  batchForecast: (itemIds: string[], horizon?: number): Promise<DemandForecastResult[]> =>
    apiPost<DemandForecastResult[]>('/private/forecasting/batch-forecast', { item_ids: itemIds, horizon }),
};