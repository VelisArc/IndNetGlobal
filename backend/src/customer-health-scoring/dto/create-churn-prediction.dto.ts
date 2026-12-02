import { ChurnRiskLevel, PredictionModel } from '../entities';

export interface CreateChurnPredictionDto {
  customer_id: string;
  customer_name?: string;
  churn_probability: number;
  risk_level: ChurnRiskLevel;
  model: PredictionModel;
  model_version: string;
  feature_importance?: Record<string, number>;
  top_risk_drivers?: string[];
  protective_factors?: string[];
  recommended_interventions?: string[];
  predicted_churn_date?: Date;
  expected_arr_at_risk?: number;
  confidence_score?: number;
}
