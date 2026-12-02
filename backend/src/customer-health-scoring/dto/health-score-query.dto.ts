import { HealthScoreBand, HealthTrend } from '../entities';

export interface HealthScoreQueryDto {
  page?: number;
  limit?: number;
  score_band?: HealthScoreBand;
  trend?: HealthTrend;
  csm_id?: string;
  search?: string;
  min_score?: number;
  max_score?: number;
  min_churn_probability?: number;
  max_churn_probability?: number;
}
