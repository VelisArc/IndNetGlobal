import { apiClient } from './client';

export interface PredictiveModelRecord {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  model_type: string;
  algorithm: string;
  status: string;
  target_variable: string;
  feature_columns: string[];
  accuracy_metrics?: Record<string, any>;
  tags?: string[];
  created_at: string;
  updated_at: string;
}

export interface PredictiveForecastRecord {
  id: string;
  organization_id: string;
  model_id?: string;
  model_type: string;
  entity_type: string;
  entity_id: string;
  horizon: string;
  forecast_type?: string;
  status: string;
  confidence_level?: number;
  predicted_values?: any[];
  actual_values?: Record<string, number>;
  created_at: string;
}

export interface PredictiveScenarioRecord {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  scenario_type: string;
  scope: string;
  status: string;
  iterations?: number;
  completed_iterations?: number;
  summary_statistics?: Record<string, any>;
  created_at: string;
}

export interface CreatePredictiveModelPayload {
  organization_id: string;
  name: string;
  description?: string;
  model_type: string;
  algorithm: string;
  target_variable: string;
  feature_columns: string[];
  hyperparameters?: Record<string, any>;
  training_config?: Record<string, any>;
  tags?: string[];
}

export interface GenerateForecastPayload {
  organization_id: string;
  model_type: string;
  entity_type: string;
  entity_id: string;
  horizon: string;
  forecast_type?: string;
  confidence_level?: number;
  scenarios?: any[];
  metadata?: Record<string, any>;
}

export class PredictiveIntelligenceAPIClient {
  private readonly basePath = '/predictive-intelligence';

  async createModel(payload: CreatePredictiveModelPayload): Promise<PredictiveModelRecord> {
    return apiClient.post(`${this.basePath}/models`, payload);
  }

  async getModels(params: {
    organization_id: string;
    model_type?: string;
    status?: string;
    algorithm?: string;
  }): Promise<PredictiveModelRecord[]> {
    return apiClient.get(`${this.basePath}/models`, params);
  }

  async getModel(id: string, organization_id: string): Promise<PredictiveModelRecord> {
    return apiClient.get(`${this.basePath}/models/${id}`, { organization_id });
  }

  async retrainModel(id: string, organization_id: string): Promise<PredictiveModelRecord> {
    return apiClient.post(`${this.basePath}/models/${id}/retrain?organization_id=${encodeURIComponent(organization_id)}`);
  }

  async deployModel(id: string, organization_id: string): Promise<PredictiveModelRecord> {
    return apiClient.post(`${this.basePath}/models/${id}/deploy?organization_id=${encodeURIComponent(organization_id)}`);
  }

  async deleteModel(id: string): Promise<void> {
    return apiClient.delete(`${this.basePath}/models/${id}`);
  }

  async generateForecast(payload: GenerateForecastPayload): Promise<PredictiveForecastRecord> {
    return apiClient.post(`${this.basePath}/forecasts`, payload);
  }

  async generateBatchForecasts(payload: {
    organization_id: string;
    model_type: string;
    entities: Array<{ entity_type: string; entity_id: string }>;
    horizon: string;
  }): Promise<PredictiveForecastRecord[]> {
    return apiClient.post(`${this.basePath}/forecasts/batch`, payload);
  }

  async getForecasts(params: {
    organization_id: string;
    model_id?: string;
    entity_type?: string;
    entity_id?: string;
    status?: string;
  }): Promise<PredictiveForecastRecord[]> {
    return apiClient.get(`${this.basePath}/forecasts`, params);
  }

  async validateForecast(
    id: string,
    actual_values: Record<string, number>,
  ): Promise<PredictiveForecastRecord> {
    return apiClient.post(`${this.basePath}/forecasts/${id}/validate`, { actual_values });
  }

  async generateDemandForecast(payload: {
    organization_id: string;
    product_ids?: string[];
    category_ids?: string[];
    location_ids?: string[];
    customer_segment_ids?: string[];
    horizon: string;
    include_promotions: boolean;
    include_seasonality: boolean;
    include_external_factors: boolean;
    confidence_level: number;
  }): Promise<any[]> {
    return apiClient.post(`${this.basePath}/forecasts/demand`, payload);
  }

  async generateSupplyForecast(payload: {
    organization_id: string;
    supplier_ids?: string[];
    category_ids?: string[];
    material_ids?: string[];
    horizon: string;
    include_lead_time_variability: boolean;
    include_supplier_risk: boolean;
    include_market_conditions: boolean;
    confidence_level: number;
  }): Promise<any[]> {
    return apiClient.post(`${this.basePath}/forecasts/supply`, payload);
  }

  async generatePriceForecast(payload: {
    organization_id: string;
    material_ids?: string[];
    category_ids?: string[];
    supplier_ids?: string[];
    region_ids?: string[];
    horizon: string;
    include_commodity_indices: boolean;
    include_currency_impact: boolean;
    include_supplier_cost_structure: boolean;
    include_market_demand: boolean;
    confidence_level: number;
  }): Promise<any[]> {
    return apiClient.post(`${this.basePath}/forecasts/price`, payload);
  }

  async generateRiskForecast(payload: {
    organization_id: string;
    risk_categories?: string[];
    business_units?: string[];
    horizon: string;
    include_external_threats: boolean;
    include_operational_risks: boolean;
    include_financial_risks: boolean;
    include_compliance_risks: boolean;
    include_cyber_risks: boolean;
    confidence_level: number;
  }): Promise<any[]> {
    return apiClient.post(`${this.basePath}/forecasts/risk`, payload);
  }

  async generateAnomalyForecast(payload: {
    organization_id: string;
    modules?: string[];
    entity_types?: string[];
    horizon: string;
    include_seasonal_patterns: boolean;
    include_correlation_patterns: boolean;
    include_ml_predictions: boolean;
    confidence_level: number;
  }): Promise<any[]> {
    return apiClient.post(`${this.basePath}/forecasts/anomaly`, payload);
  }

  async createScenario(payload: {
    organization_id: string;
    name: string;
    description?: string;
    scenario_type: string;
    scope: string;
    base_assumptions: Record<string, any>;
    variable_parameters: any[];
    constraints?: any[];
    objectives?: any[];
    simulation_config?: Record<string, any>;
    iterations?: number;
    tags?: string[];
  }): Promise<PredictiveScenarioRecord> {
    return apiClient.post(`${this.basePath}/scenarios`, payload);
  }

  async runScenario(id: string): Promise<PredictiveScenarioRecord> {
    return apiClient.post(`${this.basePath}/scenarios/${id}/run`);
  }

  async getScenarioTemplates(): Promise<any[]> {
    return apiClient.get(`${this.basePath}/scenarios/templates`);
  }

  async getScenarios(params: {
    organization_id: string;
    scenario_type?: string;
    scope?: string;
    status?: string;
  }): Promise<PredictiveScenarioRecord[]> {
    return apiClient.get(`${this.basePath}/scenarios`, params);
  }

  async compareScenarios(scenario_ids: string[]): Promise<any> {
    return apiClient.post(`${this.basePath}/scenarios/compare`, { scenario_ids });
  }

  async getAccuracyReport(modelId: string, start: string, end: string): Promise<any> {
    return apiClient.get(`${this.basePath}/accuracy/${modelId}`, { start, end });
  }

  async getModelHealth(modelId: string, start: string, end: string): Promise<any> {
    return apiClient.get(`${this.basePath}/health/${modelId}`, { start, end });
  }
}

export const predictiveIntelligenceAPI = new PredictiveIntelligenceAPIClient();
