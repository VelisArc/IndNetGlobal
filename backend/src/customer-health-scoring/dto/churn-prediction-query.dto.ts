import { ChurnRiskLevel, PredictionModel } from '../entities';

export interface ChurnPredictionQueryDto {
  page?: number;
  limit?: number;
  risk_level?: ChurnRiskLevel;
  model?: PredictionModel;
  search?: string;
  min_probability?: number;
  max_probability?: number;
}
